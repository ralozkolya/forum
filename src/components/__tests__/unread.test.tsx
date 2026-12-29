import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { FlatList } from 'react-native';

import { fetchForum, fetchTopic } from '@/api';
import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import ForumScreen from '@/app/forum/[id]';
import TopicScreen from '@/app/topic/[id]';
import { settings } from '@/lib/settings';
import { createStore, useStore } from '@/lib/store';
import { buildForumPage, buildPost, buildTopic, buildTopicPage } from '@/lib/testing/builders';
import { CHALLENGE_ANSWER, MEMBER } from '@/lib/testing/forumAccount';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';
import { ForumError } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const LABEL = 'First unread post';
const LINK = 'https://forum.ge/?f=5&showtopic=2&view=getnewpost';
const POST_ID = 102;
const FORUM = { id: '5' };

interface Answer {
  status?: number;
  headers?: Record<string, string>;
  html: string;
}
const FOUND: Answer = {
  status: 302,
  headers: { location: `https://forum.ge/?showtopic=2&f=&st=30&#entry${POST_ID}` },
  html: '',
};

const mockForum = jest.mocked(fetchForum);
const mockTopic = jest.mocked(fetchTopic);
const mockPush = jest.mocked(router.push);
const realFetch = globalThis.fetch;
const requests: string[] = [];
let answer: Answer | Error;
let gate: Promise<void>;

const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));
const buttons = () => screen.queryAllByRole('button', { name: LABEL });
const params = (offset?: number, post?: number) => ({
  pathname: '/topic/[id]',
  params: {
    id: '2',
    title: 'Fresh',
    ...(offset === undefined ? {} : { offset: String(offset) }),
    ...(post === undefined ? {} : { post: String(post) }),
  },
});

function hold() {
  let release = () => {};
  gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

const topics = () => [
  buildTopic({ id: 1, title: 'Seen', lastPageOffset: 45 }),
  buildTopic({ id: 2, title: 'Fresh', lastPageOffset: 45, unread: true, firstUnreadUrl: LINK }),
];

const inTopic = createStore(false);

/** The forum's list, and in its place the topic that was opened from it. */
function Screens() {
  return useStore(inTopic) ? <TopicScreen /> : <ForumScreen />;
}

function goBack() {
  setRouteParams(FORUM);
  inTopic.set(false);
}

function followLinks() {
  mockPush.mockImplementation((to) => {
    setRouteParams((to as { params: Record<string, string> }).params);
    inTopic.set(true);
  });
}

async function openForum(ui = <ForumScreen />) {
  await renderWithProviders(ui, { staleTime: 60_000 });
  await screen.findByText('Fresh');
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockPush.mockReset();
  inTopic.set(false);
  await browserSession.clear();
  await signIn(MEMBER);
  setRouteParams(FORUM);
  setScreenFocused(true);
  mockForum.mockReset().mockResolvedValue(buildForumPage(topics()));
  mockTopic
    .mockReset()
    .mockResolvedValue(
      buildTopicPage([buildPost({ id: 101 }), buildPost({ id: POST_ID, number: 32 })], 30, 32),
    );
  requests.length = 0;
  answer = FOUND;
  gate = Promise.resolve();
  globalThis.fetch = (async (url: string) => {
    requests.push(url);
    await gate;
    if (answer instanceof Error) throw answer;
    const { status = 200, headers = {}, html } = answer;
    return {
      ok: status === 200,
      status,
      url,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => html,
    };
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('only an unread topic of a member has the button, and nothing is asked for by itself', async () => {
  await openForum();
  expect(buttons()).toHaveLength(1);
  expect(screen.queryByLabelText(/last page/i)).toBeNull();
  await act(() => signIn(null));
  expect(buttons()).toHaveLength(0);
  expect(requests).toEqual([]);
});

test('opens the topic at the first unread post', async () => {
  await openForum();
  await fireEvent.press(buttons()[0]);
  await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
  expect(router.push).toHaveBeenCalledWith(params(30, POST_ID));
  expect(requests).toEqual([LINK]);
});

test('the topic loads that very page and goes to the post', async () => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  followLinks();
  await openForum(<Screens />);
  await fireEvent.press(buttons()[0]);
  await screen.findByTestId('post-list');
  expect(mockTopic.mock.calls.map(([id, query]) => [id, query])).toEqual([[2, { offset: 30 }]]);
  const { index } = scroll.mock.calls[0][0];
  expect(screen.getByTestId('post-list').props.data[index].key).toBe(`${POST_ID}-header`);
  scroll.mockRestore();
});

test('a first page is not asked for twice either', async () => {
  answer = { ...FOUND, headers: { location: `https://forum.ge/?showtopic=2&st=0&#entry${POST_ID}` } };
  await openForum();
  await fireEvent.press(buttons()[0]);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(params(0, POST_ID)));
});

test('is busy while it asks, and asks once', async () => {
  const release = hold();
  await openForum();
  await act(async () => {
    fireEvent.press(buttons()[0]);
    fireEvent.press(buttons()[0]);
  });
  expect(buttons()[0]).toBeBusy();
  await fireEvent.press(buttons()[0]);
  expect(requests).toEqual([LINK]);
  await release();
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(buttons()[0]).not.toBeBusy();
});

test('an answer that comes after another screen was opened opens nothing', async () => {
  const release = hold();
  await openForum();
  await fireEvent.press(buttons()[0]);
  await fireEvent.press(screen.getByText('Seen'));
  expect(router.push).toHaveBeenCalledTimes(1);
  await act(() => setScreenFocused(false));
  await release();
  expect(router.push).toHaveBeenCalledTimes(1);
});

test.each<[string, Answer | Error]>([
  ['an answer it cannot read', { html: '<html></html>' }],
  ['no connection', new Error('offline')],
])('%s opens the last page without a message', async (_, failure) => {
  answer = failure;
  await openForum();
  await fireEvent.press(buttons()[0]);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith(params(45)));
  expect(requests).toHaveLength(1);
  expect(screen.queryByText(/could not|error|failed/i)).toBeNull();
});

test('a browser check opens the check, and the member presses again', async () => {
  answer = CHALLENGE_ANSWER;
  await openForum();
  await fireEvent.press(buttons()[0]);
  await waitFor(() =>
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/verify',
      params: { url: 'https://forum.ge/' },
    }),
  );
  expect(requests).toHaveLength(1);
  answer = FOUND;
  await fireEvent.press(buttons()[0]);
  await waitFor(() => expect(router.push).toHaveBeenLastCalledWith(params(30, POST_ID)));
  expect(requests).toHaveLength(2);
});

describe('the marker', () => {
  test.each([
    ['the button', () => buttons()[0]],
    ['the row', () => screen.getByText('Fresh')],
  ])('is gone after the topic was opened with %s', async (_, target) => {
    followLinks();
    await openForum(<Screens />);
    await fireEvent.press(target());
    await screen.findByTestId('post-list');
    await act(() => goBack());
    expect(screen.getByText('Fresh')).toBeOnTheScreen();
    expect(buttons()).toHaveLength(0);
    expect(mockForum).toHaveBeenCalledTimes(1);
  });

  test('stays when the topic could not be loaded', async () => {
    mockTopic.mockRejectedValue(new ForumError('network', 'x'));
    followLinks();
    await openForum(<Screens />);
    await fireEvent.press(screen.getByText('Fresh'));
    await screen.findByText('Retry');
    await act(() => goBack());
    expect(buttons()).toHaveLength(1);
  });

  test('comes back with new posts, which a page loaded before does not hide', async () => {
    followLinks();
    await openForum(<Screens />);
    await fireEvent.press(screen.getByText('Fresh'));
    await screen.findByTestId('post-list');
    await act(() => goBack());
    await act(async () => screen.getByTestId('topic-list').props.refreshControl.props.onRefresh());
    await waitFor(() => expect(buttons()).toHaveLength(1));

    await fireEvent.press(screen.getByText('Fresh'));
    await waitFor(() => expect(mockTopic).toHaveBeenCalledTimes(2));
    await act(() => goBack());
    expect(buttons()).toHaveLength(0);
  });
});

test('holding the button names it and asks nothing', async () => {
  await openForum();
  expect(screen.queryByText(LABEL)).toBeNull();
  await fireEvent(buttons()[0], 'longPress');
  expect(screen.getByText(LABEL)).toBeOnTheScreen();
  await fireEvent(buttons()[0], 'pressOut');
  expect(requests).toEqual([]);
});

test('is named in Georgian', async () => {
  await settings.set('language', 'ka');
  await openForum();
  expect(screen.getByRole('button', { name: 'პირველი წაუკითხავი პოსტი' })).toBeOnTheScreen();
});
