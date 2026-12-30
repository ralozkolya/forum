import { fireEvent, screen } from '@testing-library/react-native';
import { Menu } from 'react-native-paper';

import { fetchForum, fetchTopic } from '@/api';
import ForumScreen from '@/app/forum/[id]';
import SettingsScreen from '@/app/settings';
import TopicScreen from '@/app/topic/[id]';
import { buildForumPage, buildPost, buildTopic, buildTopicPage } from '@/lib/testing/builders';
import { renderAllRows } from '@/lib/testing/list';
import { menuItems, pressMenuButton } from '@/lib/testing/menu';
import { setRouteParams } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('react-native-paper', () => {
  const paper = jest.requireActual('react-native-paper');
  return { ...paper, Menu: Object.assign(jest.fn(paper.Menu), { Item: paper.Menu.Item }) };
});

const POSTS = 15;

let consoleError: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => consoleError.mockRestore());

// Outside `act`, where the end of an animation that a component plays on mount logs an error.
const letTimersRun = () => new Promise<void>((resolve) => setTimeout(resolve, 60));

async function openTopic() {
  const posts = Array.from({ length: POSTS }, (_, i) => buildPost({ id: i + 1, number: i + 1 }));
  jest.mocked(fetchTopic).mockResolvedValue(buildTopicPage(posts));
  setRouteParams({ id: '1' });
  await renderWithProviders(<TopicScreen />);
  await screen.findByTestId('post-list');
}

async function openForum() {
  jest.mocked(fetchForum).mockResolvedValue(buildForumPage([buildTopic()]));
  setRouteParams({ id: '5' });
  await renderWithProviders(<ForumScreen />);
  await screen.findByText('Topic');
}

const openSettings = async () => void (await renderWithProviders(<SettingsScreen />));

test.each([
  ['topic', openTopic, 'Actions for post 2'],
  ['forum', openForum, 'Sort topics'],
  ['settings', openSettings, 'Theme'],
])('the %s page mounts no menu before one is opened', async (_, open, label) => {
  await open();
  await letTimersRun();
  expect(consoleError.mock.calls).toEqual([]);
  expect(Menu).not.toHaveBeenCalled();

  await pressMenuButton(label);
  expect(Menu).toHaveBeenCalled();
  expect(menuItems().length).toBeGreaterThan(0);
});

test('no row of a topic page updates by itself after it is shown', async () => {
  await openTopic();
  await renderAllRows('post-list');
  expect(screen.getAllByLabelText(/^Actions for post \d+$/)).toHaveLength(POSTS);
  await letTimersRun();
  expect(consoleError.mock.calls).toEqual([]);
  expect(Menu).not.toHaveBeenCalled();
});

test.each([
  ['topic', openTopic, 'Actions for post 2'],
  ['forum', openForum, 'Sort topics'],
  ['settings', openSettings, 'Theme'],
])('a %s menu opens again while it is still closing', async (_, open, label) => {
  await open();
  await pressMenuButton(label);
  await fireEvent.press(screen.getByLabelText('Close', { includeHiddenElements: true }));
  await pressMenuButton(label);
  await letTimersRun();
  expect(menuItems().length).toBeGreaterThan(0);
});
