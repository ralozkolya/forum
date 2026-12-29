import { act, fireEvent, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { AppState, BackHandler } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

import { PostBody } from '@/components/body/PostBody';
import { RESERVED_TWEET_HEIGHT } from '@/components/body/TweetView';
import { TopicListRow } from '@/components/post/TopicListRow';
import { EXIT_FULLSCREEN_SCRIPT, FULLSCREEN_ON } from '@/lib/embedPlayer';
import { settings } from '@/lib/settings';
import { activePlayerId } from '@/lib/store';
import { buildEmbed } from '@/lib/testing/builders';
import { setScreenFocused } from '@/lib/testing/mockRouter';
import { injectJavaScript } from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';
import type { BlockNode } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

// Choices and heights last for the session, so every test gets a tweet of its own.
let lastId = 100;
let tweet: BlockNode & { type: 'embed' };
const buildTweet = (url: string) =>
  buildEmbed({ provider: 'twitter', url, videoId: null, isVideo: false });

beforeEach(async () => {
  lastId += 1;
  tweet = buildTweet(`https://twitter.com/user/status/${lastId}?s=20`);
  await settings.set('autoExpandTweets', true);
  jest.clearAllMocks();
  setScreenFocused(true);
});

const frames = () => screen.queryAllByTestId('tweet-frame');
const props = () => screen.getByTestId('tweet-frame').props as WebViewProps;
const box = () => screen.getByTestId('tweet-box');
const show = (index = 0) => fireEvent.press(screen.getAllByLabelText('Show tweet')[index]);
const hide = (index = 0) => fireEvent.press(screen.getAllByLabelText('Hide tweet')[index]);
const send = (name: string, nativeEvent: object = {}, index = 0) =>
  fireEvent(frames()[index], name, { nativeEvent });
const report = (message: object, index = 0) =>
  send('message', { data: JSON.stringify(message) }, index);
const FAILED = 'This tweet could not be shown here.';

describe('with automatic tweets off', () => {
  beforeEach(() => settings.set('autoExpandTweets', false));

  test('a tap expands the card without leaving the app, and another collapses it', async () => {
    await renderWithProviders(<PostBody blocks={[tweet]} />);
    expect(frames()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Show tweet' })).toBeCollapsed();
    await fireEvent.press(screen.getByText('twitter.com'));
    expect(frames()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Hide tweet' })).toBeExpanded();
    await hide();
    expect(frames()).toHaveLength(0);
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  test('the icon button opens the browser and leaves the card alone', async () => {
    await renderWithProviders(<PostBody blocks={[tweet]} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open in browser' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(tweet.url);
    expect(frames()).toHaveLength(0);
  });

  test('a tweet expanded by hand is still expanded, at its height, after a remount', async () => {
    const { rerender } = await renderWithProviders(<PostBody blocks={[tweet]} />);
    await show();
    await report({ type: 'height', height: 512 });
    await rerender(<PostBody blocks={[]} />);
    expect(frames()).toHaveLength(0);
    await rerender(<PostBody blocks={[tweet]} />);
    expect(frames()).toHaveLength(1);
    expect(box()).toHaveStyle({ height: 512 });
  });

  test('the same tweet in a quote expands separately', async () => {
    const quote: BlockNode = { type: 'quote', author: null, date: null, children: [tweet] };
    await renderWithProviders(<PostBody blocks={[tweet, quote]} />);
    await show(1);
    expect(frames()).toHaveLength(1);
    await show(0);
    expect(frames()).toHaveLength(2);
  });

  test('the same tweet in another post expands separately', async () => {
    const row = (key: string) => <TopicListRow item={{ type: 'block', key, block: tweet }} />;
    await renderWithProviders(
      <>
        {row('1-0')}
        {row('2-0')}
      </>,
    );
    await show(0);
    expect(frames()).toHaveLength(1);
    expect(screen.getAllByLabelText('Show tweet')).toHaveLength(1);
  });

  test('a playing video and a tweet do not stop each other', async () => {
    await renderWithProviders(<PostBody blocks={[buildEmbed(), tweet]} />);
    await fireEvent.press(screen.getByLabelText('Play video'));
    const playing = activePlayerId.get();
    await show();
    expect(activePlayerId.get()).toBe(playing);
    expect(screen.getByTestId('embed-player')).toBeOnTheScreen();
    expect(frames()).toHaveLength(1);
  });
});

test('tweets are expanded by default, isolated from cookies and unable to scroll', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  expect(props()).toMatchObject({
    source: {
      html: expect.stringContaining(`createTweet('${lastId}', box, { theme: 'light', lang: 'en'`),
      baseUrl: 'https://ge.forumclient.app/',
    },
    thirdPartyCookiesEnabled: false,
    mediaPlaybackRequiresUserAction: true,
    allowsFullscreenVideo: true,
    scrollEnabled: false,
  });
  expect(props().incognito).toBeUndefined();
});

test('the setting moves the untouched cards at once but not the chosen ones', async () => {
  await renderWithProviders(<PostBody blocks={[tweet, tweet, tweet]} />);
  expect(frames()).toHaveLength(3);
  await hide(0);
  await hide(0);
  await show(1);
  // Now: hidden by hand, shown by hand, untouched.
  expect(frames()).toHaveLength(2);
  await act(() => settings.set('autoExpandTweets', false));
  expect(frames()).toHaveLength(1);
  await act(() => settings.set('autoExpandTweets', true));
  expect(frames()).toHaveLength(2);
});

test('a tweet collapsed by hand stays collapsed after a remount', async () => {
  const { rerender } = await renderWithProviders(<PostBody blocks={[tweet]} />);
  await hide();
  await rerender(<PostBody blocks={[]} />);
  await rerender(<PostBody blocks={[tweet]} />);
  expect(frames()).toHaveLength(0);
  expect(screen.getByLabelText('Show tweet')).toBeOnTheScreen();
});

test('the card has a reserved height until the page reports one, then follows it', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  expect(box()).toHaveStyle({ height: RESERVED_TWEET_HEIGHT });
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  await report({ type: 'height', height: 99_999 });
  await send('message', { data: 'nonsense' });
  expect(box()).toHaveStyle({ height: RESERVED_TWEET_HEIGHT });
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  await report({ type: 'height', height: 320 });
  expect(box()).toHaveStyle({ height: 320 });
  expect(screen.queryByLabelText('Loading')).toBeNull();
  await report({ type: 'height', height: 610 });
  expect(box()).toHaveStyle({ height: 610 });
});

test('a missing tweet offers the browser, also after a remount, until it is shown again', async () => {
  const { rerender } = await renderWithProviders(<PostBody blocks={[tweet]} />);
  await report({ type: 'missing' });
  expect(frames()).toHaveLength(0);
  expect(screen.getByText(FAILED)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Open in browser'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(tweet.url);
  await rerender(<PostBody blocks={[]} />);
  await rerender(<PostBody blocks={[tweet]} />);
  expect(screen.getByText(FAILED)).toBeOnTheScreen();
  await hide();
  await show();
  expect(frames()).toHaveLength(1);
});

test.each(['error', 'renderProcessGone', 'message'])(
  'a failed load (%s) is tried again when the row returns',
  async (name) => {
    const { rerender } = await renderWithProviders(<PostBody blocks={[tweet]} />);
    await send(name, { data: '{"type":"error"}' });
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    await rerender(<PostBody blocks={[]} />);
    await rerender(<PostBody blocks={[tweet]} />);
    expect(frames()).toHaveLength(1);
  },
);

test('leaving the screen unloads the page and keeps the card at its height', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  await report({ type: 'height', height: 450 });
  await act(async () => setScreenFocused(false));
  expect(frames()).toHaveLength(0);
  expect(box()).toHaveStyle({ height: 450 });
  await act(async () => setScreenFocused(true));
  expect(frames()).toHaveLength(1);
  expect(box()).toHaveStyle({ height: 450 });
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
});

test('leaving the app unloads the page until the return', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  await report({ type: 'height', height: 450 });
  const [, onChange] = jest.mocked(AppState.addEventListener).mock.calls.at(-1)!;
  await act(async () => onChange('background'));
  expect(frames()).toHaveLength(0);
  expect(box()).toHaveStyle({ height: 450 });
  await act(async () => onChange('active'));
  expect(frames()).toHaveLength(1);
});

test('links open in the browser and never in the card', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  type Request = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];
  const allows = (url: string) => props().onShouldStartLoadWithRequest?.({ url } as Request);
  expect(allows('https://twitter.com/user')).toBe(false);
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://twitter.com/user');
  await send('openWindow', { targetUrl: 'https://x.com/hashtag/tag' });
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://x.com/hashtag/tag');
  expect(allows('intent://x')).toBe(false);
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(2);
});

test('a page that got past the guard is replaced by the tweet', async () => {
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  await report({ type: 'height', height: 450 });
  await send('loadStart', { url: 'https://ge.forumclient.app/' });
  expect(screen.queryByLabelText('Loading')).toBeNull();
  await send('loadStart', { url: 'https://x.com/user' });
  // A new page is loading in its place.
  expect(frames()).toHaveLength(1);
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
});

test('Back leaves the fullscreen of a video in a tweet', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await renderWithProviders(<PostBody blocks={[tweet]} />);
  await send('message', { data: FULLSCREEN_ON });
  const onBack = listen.mock.calls[0][1] as () => boolean;
  expect(onBack()).toBe(true);
  expect(injectJavaScript).toHaveBeenCalledWith(EXIT_FULLSCREEN_SCRIPT);
  listen.mockRestore();
});

test('a Twitter address without a tweet keeps the plain card', async () => {
  await renderWithProviders(<PostBody blocks={[buildTweet('https://x.com/user')]} />);
  expect(frames()).toHaveLength(0);
  expect(screen.queryByLabelText('Hide tweet')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Open x.com'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://x.com/user');
});
