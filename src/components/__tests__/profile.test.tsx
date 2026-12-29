import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Share } from 'react-native';

import { fetchProfile, fetchTopic } from '@/api';
import TopicScreen from '@/app/topic/[id]';
import ProfileScreen from '@/app/user/[id]';
import { settings } from '@/lib/settings';
import { buildPost, buildProfile, buildTopicPage, paragraph } from '@/lib/testing/builders';
import { pressMenuButton } from '@/lib/testing/menu';
import { setRouteParams } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';
import { ForumError } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const mockProfile = jest.mocked(fetchProfile);
const mockTopic = jest.mocked(fetchTopic);
const URL = 'https://forum.ge/?showuser=7';

const FULL = buildProfile({
  title: 'Explorer',
  activity: {
    postCount: 12_345,
    postsPerDay: 4.7,
    joined: Date.UTC(2014, 1, 11),
    lastPostAt: new Date(2019, 2, 4, 9, 5).getTime(),
    mostActiveIn: { forum: { id: 5, name: 'Cars' }, postCount: 1903 },
    online: true,
  },
  information: {
    website: 'https://example.com/me',
    birthday: Date.UTC(1985, 5, 7),
    location: 'Kutaisi',
    interests: 'Chess',
    gender: 'მდედრობითი',
  },
  contact: { skype: 'made_up', icq: null, yahoo: null, msn: null },
  signature: [paragraph('my signature')],
});

beforeEach(() => {
  jest.clearAllMocks();
  setRouteParams({ id: '7', name: 'From params' });
});

afterEach(() => settings.set('relativeTimes', true));

async function open(profile = FULL) {
  mockProfile.mockResolvedValue(profile);
  await renderWithProviders(<ProfileScreen />);
  await screen.findByTestId('profile');
}

const expectTexts = (texts: string[]) => {
  for (const text of texts) expect(screen.getByText(text)).toBeOnTheScreen();
};

test('shows a full profile', async () => {
  await settings.set('relativeTimes', false);
  await open();
  expect(screen.getByTestId('header-title')).toHaveTextContent('nino');
  expectTexts(['Explorer · Members', 'Activity', 'Information', 'Contact', 'Signature']);
  expectTexts(['12,345', '4.7', 'Feb 11, 2014', 'Cars', '1,903 posts', 'Online', 'Mar 4, 2019, 09:05']);
  expectTexts(['https://example.com/me', 'Jun 7, 1985', 'Kutaisi', 'Chess', 'Female']);
  expectTexts(['Skype', 'made_up', 'my signature']);
  expect(screen.queryByText('ICQ')).toBeNull();
});

test('shows a profile in Georgian', async () => {
  await settings.set('language', 'ka');
  await open();
  expectTexts(['აქტიურობა', 'ინფორმაცია', 'კომუნიკაცია', 'ხელმოწერა', 'შემოსულია']);
  expectTexts(['11 თებ. 2014', '7 ივნ. 1985', 'მდედრობითი']);
});

test('hides rows and sections without information', async () => {
  await open(buildProfile());
  expectTexts(['Activity', 'Posts', '0']);
  const absent = ['Posts per day', 'Joined', 'Last post', 'Most active in', 'Status'];
  for (const text of [...absent, 'Information', 'Contact', 'Signature']) {
    expect(screen.queryByText(text)).toBeNull();
  }
});

test('shows a gender the app does not know as it is', async () => {
  await open(buildProfile({ information: { ...FULL.information, gender: 'არ ვამხელ' } }));
  expect(screen.getByText('არ ვამხელ')).toBeOnTheScreen();
});

test('opens the most active forum in the app and the website in the browser', async () => {
  await open();
  await fireEvent.press(screen.getByText('Cars'));
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/forum/[id]',
    params: { id: '5', name: 'Cars' },
  });
  await fireEvent.press(screen.getByText('https://example.com/me'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://example.com/me');
});

async function chooseInHeaderMenu(title: string) {
  await pressMenuButton('More options');
  await fireEvent.press(await screen.findByText(title, { includeHiddenElements: true }));
}

test('the header menu opens the profile page in the browser', async () => {
  await open();
  await chooseInHeaderMenu('Open in browser');
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(URL);
});

test('the header menu shares the profile page', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({
    action: 'sharedAction',
    activityType: undefined,
  });
  await open();
  await chooseInHeaderMenu('Share');
  expect(share).toHaveBeenLastCalledWith({ message: `nino\n${URL}` });
});

test('a missing profile says so under the name it was opened with', async () => {
  mockProfile.mockRejectedValue(new ForumError('not_found', 'x', URL));
  await renderWithProviders(<ProfileScreen />);
  expect(await screen.findByText('This profile could not be found.')).toBeOnTheScreen();
  expect(screen.getByTestId('header-title')).toHaveTextContent('From params');
});

test('a browser check can be passed from here', async () => {
  mockProfile.mockRejectedValue(new ForumError('blocked', 'x', URL));
  await renderWithProviders(<ProfileScreen />);
  await fireEvent.press(await screen.findByText('Verify'));
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/verify', params: { url: URL } });
});

test('pulling refreshes the profile', async () => {
  await open();
  mockProfile.mockResolvedValue(buildProfile({ name: 'renamed' }));
  await act(() => screen.getByTestId('profile').props.refreshControl.props.onRefresh());
  expect(await screen.findAllByText('renamed')).toHaveLength(2);
  expect(mockProfile).toHaveBeenCalledTimes(2);
});

describe('post menu', () => {
  const openPostMenu = async (id: number | null) => {
    const { author } = buildPost();
    mockTopic.mockResolvedValue(buildTopicPage([buildPost({ author: { ...author, id } })]));
    await renderWithProviders(<TopicScreen />);
    await screen.findByLabelText('Actions for post 1');
    await pressMenuButton('Actions for post 1');
    await screen.findAllByText('Share', { includeHiddenElements: true });
  };

  test('opens the profile of a member', async () => {
    await openPostMenu(7);
    await fireEvent.press(screen.getByText('Profile', { includeHiddenElements: true }));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/user/[id]',
      params: { id: '7', name: 'nino' },
    });
  });

  test('has no profile for a guest', async () => {
    await openPostMenu(null);
    expect(screen.queryByText('Profile', { includeHiddenElements: true })).toBeNull();
  });
});
