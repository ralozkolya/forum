import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Share } from 'react-native';

import { fetchProfile, fetchTopic } from '@/api';
import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import TopicScreen from '@/app/topic/[id]';
import ProfileScreen from '@/app/user/[id]';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { buildPost, buildProfile, buildTopicPage, paragraph } from '@/lib/testing/builders';
import { menuItems, pressMenuButton } from '@/lib/testing/menu';
import {
  contactLink,
  CONTACTS_URL,
  contactsPage,
  installMessagesSite,
  redirectTo,
  refusedPage,
} from '@/lib/testing/messagesSite';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';
import {
  CHALLENGE_ANSWER,
  floodPage,
  installSearchSite,
  MEMBER_POSTS_URL,
  RESULTS_URL,
} from '@/lib/testing/searchSite';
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
    warnLevel: null,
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

describe('the button for the last posts', () => {
  const realFetch = globalThis.fetch;
  const button = () => screen.getByRole('button', { name: /Last 1000 posts$/ });
  let site: ReturnType<typeof installSearchSite>;

  beforeEach(async () => {
    await browserSession.clear();
    snackbarMessage.set(null);
    setScreenFocused(true);
    site = installSearchSite();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const openWithLink = () => open(buildProfile({ postsSearchUrl: MEMBER_POSTS_URL }));

  test('is absent without the link', async () => {
    await open();
    expect(screen.queryByText('Last 1000 posts')).toBeNull();
  });

  test('searches once and opens the results under the name of the member', async () => {
    await openWithLink();
    expect(site.requests).toEqual([]);
    await act(async () => {
      fireEvent.press(button());
      fireEvent.press(button());
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/search/results',
        params: { url: RESULTS_URL, query: 'nino' },
      }),
    );
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(site.log()).toEqual([`GET ${MEMBER_POSTS_URL}`]);
  });

  // Holds the forum's answer back until it is released.
  function holdAnswer() {
    const answer = globalThis.fetch;
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    globalThis.fetch = (async (...request: Parameters<typeof fetch>) => {
      await held;
      return answer(...request);
    }) as typeof fetch;
    return () => release();
  }

  test('is busy while the forum searches', async () => {
    const release = holdAnswer();
    await openWithLink();
    expect(button()).toBeEnabled();
    await fireEvent.press(button());
    expect(button()).toBeDisabled();
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    await act(async () => release());
    await waitFor(() => expect(button()).toBeEnabled());
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  test('opens nothing after the user has left the screen', async () => {
    const release = holdAnswer();
    await openWithLink();
    await fireEvent.press(button());
    await act(async () => setScreenFocused(false));
    await act(async () => release());
    await waitFor(() => expect(button()).toBeEnabled());
    expect(router.push).not.toHaveBeenCalled();
    expect(snackbarMessage.get()).toBeNull();
  });

  test.each([
    ['a notice of the forum', floodPage(15), /Try again in 15 seconds/],
    ['a failure', new Error('offline'), 'The search for the posts failed. Try again.'],
  ])('tells of %s', async (_, answer, text) => {
    site.answer = answer;
    await openWithLink();
    await fireEvent.press(button());
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(router.push).not.toHaveBeenCalled();
  });

  test('leads to the browser check, and says when passing it did not help', async () => {
    site.answer = CHALLENGE_ANSWER;
    await openWithLink();
    await fireEvent.press(button());
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: MEMBER_POSTS_URL },
      }),
    );
    await browserSession.set('Test Browser');
    await fireEvent.press(button());
    expect(await screen.findByText(/^The check was passed, but/)).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledTimes(1);
  });
});

describe('the warning level', () => {
  const signIn = (id: number | null) =>
    act(() => memberSession.set(id === null ? null : { id, name: 'nino' }));
  afterEach(() => signIn(null));

  const warned = (warnLevel: number | null) =>
    buildProfile({ activity: { ...FULL.activity, warnLevel } });

  test("is shown on the member's own profile, even when it is zero", async () => {
    await signIn(7);
    await open(warned(0));
    expectTexts(['Warning level', '0%']);
  });

  test('is shown while the session knows the member by name only', async () => {
    const profile = warned(0);
    await act(() => memberSession.set({ id: null, name: profile.name }));
    await open(profile);
    expectTexts(['Warning level', '0%']);
  });

  test.each([
    ['of another member', 8, 10],
    ['to a guest', null, 10],
    ['when the page does not tell it', 7, null],
  ])('is not shown %s', async (_, id, level) => {
    await signIn(id);
    await open(warned(level));
    expect(screen.queryByText('Warning level')).toBeNull();
  });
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

describe('adding to the contacts', () => {
  const realFetch = globalThis.fetch;
  const LINK = contactLink(7);
  const ITEM = 'Add to contacts';
  let site: ReturnType<typeof installMessagesSite>;

  const signIn = (member: { id: number | null; name: string } | null) =>
    act(() => memberSession.set(member));

  beforeEach(async () => {
    await browserSession.clear();
    snackbarMessage.set(null);
    setScreenFocused(true);
    site = installMessagesSite();
    site.pages[LINK] = contactsPage();
    site.answer = redirectTo(CONTACTS_URL);
    await signIn({ id: 8, name: 'gio' });
  });
  afterEach(async () => {
    globalThis.fetch = realFetch;
    await signIn(null);
  });

  const openWithLink = () =>
    open(
      buildProfile({
        contactUrl: LINK,
        messageUrl: 'https://forum.ge/?act=Msg&CODE=4&MID=7',
      }),
    );
  const add = () => chooseInHeaderMenu(ITEM);

  function holdAnswer() {
    let release = () => {};
    site.gate = new Promise((resolve) => (release = resolve));
    return () => act(async () => release());
  }

  test('comes after the item for writing to the member', async () => {
    await openWithLink();
    await pressMenuButton('More options');
    const names = ['Send a message', ITEM, 'Open in browser', 'Share'];
    expect(menuItems()).toHaveLength(names.length);
    menuItems().forEach((item, index) => {
      expect(within(item).getByText(names[index], { includeHiddenElements: true })).toBeTruthy();
    });
  });

  test.each([
    ['to a guest', null, LINK],
    ['on the own profile', { id: 7, name: 'nino' }, LINK],
    ['on the own profile while the id is unknown', { id: null, name: 'nino' }, LINK],
    ['without the link', { id: 8, name: 'gio' }, null],
  ])('is not offered %s', async (_, member, contactUrl) => {
    await signIn(member);
    await open(buildProfile({ contactUrl }));
    await pressMenuButton('More options');
    expect(menuItems()).toHaveLength(2);
    expect(screen.queryByText(ITEM, { includeHiddenElements: true })).toBeNull();
  });

  test.each([
    ['success', redirectTo(CONTACTS_URL), 'Added to your contacts.'],
    ['the forum’s refusal', refusedPage('Already in your list'), 'Already in your list'],
    ['a failure', new Error('offline'), 'Adding to contacts failed. Try again.'],
  ])('tells of %s', async (_, answer, text) => {
    site.answer = answer;
    await openWithLink();
    expect(site.requests).toEqual([]);
    await add();
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(site.sent()).toHaveLength(1);
  });

  test('ignores a second press while the first is under way', async () => {
    const release = holdAnswer();
    await openWithLink();
    await add();
    await add();
    await release();
    await waitFor(() => expect(snackbarMessage.get()).toBe('Added to your contacts.'));
    expect(site.log()).toHaveLength(2);
    await add();
    await waitFor(() => expect(site.sent()).toHaveLength(2));
  });

  test('leads to the browser check, and says when passing it did not help', async () => {
    site.challenge = () => true;
    await openWithLink();
    await add();
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: 'https://forum.ge/' },
      }),
    );
    await browserSession.set('Test Browser');
    await add();
    expect(await screen.findByText(/^The check was passed, but/)).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  test('opens no browser check after the user has left the screen', async () => {
    const release = holdAnswer();
    await openWithLink();
    await add();
    await waitFor(() => expect(site.sent()).toHaveLength(1));
    await act(async () => setScreenFocused(false));
    site.answer = CHALLENGE_ANSWER;
    await release();
    await waitFor(() =>
      expect(snackbarMessage.get()).toBe('Adding to contacts failed. Try again.'),
    );
    expect(router.push).not.toHaveBeenCalled();
  });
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
