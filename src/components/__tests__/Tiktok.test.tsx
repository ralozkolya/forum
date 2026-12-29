import { act, fireEvent, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { AppState, BackHandler, Dimensions } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

import { PostBody } from '@/components/body/PostBody';
import { EXIT_FULLSCREEN_SCRIPT, FULLSCREEN_ON } from '@/lib/embedPlayer';
import { settings } from '@/lib/settings';
import { activePlayerId } from '@/lib/store';
import { buildEmbed } from '@/lib/testing/builders';
import { setScreenFocused } from '@/lib/testing/mockRouter';
import { injectJavaScript } from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';
import { PAUSE_TIKTOK_SCRIPT } from '@/lib/tiktok';
import type { BlockNode } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

// Choices last for the session, so every test gets a video of its own.
let lastId = 100;
let video: BlockNode & { type: 'embed' };
const youtube = buildEmbed();

beforeEach(async () => {
  lastId += 1;
  video = buildEmbed({
    provider: 'tiktok',
    url: `https://www.tiktok.com/@some.user/video/${lastId}`,
    videoId: `${lastId}`,
  });
  await settings.set('autoExpandTiktok', true);
  jest.clearAllMocks();
  setScreenFocused(true);
});

const FAILED = 'This video could not be played here.';
const frames = () => screen.queryAllByTestId('tiktok-frame');
const props = (index = 0) => frames()[index].props as WebViewProps;
const html = (index = 0) => (props(index).source as { html: string }).html;
const show = (index = 0) => fireEvent.press(screen.getAllByLabelText('Show video')[index]);
const hide = (index = 0) => fireEvent.press(screen.getAllByLabelText('Hide video')[index]);
const send = (name: string, nativeEvent: object = {}, index = 0) =>
  fireEvent(frames()[index], name, { nativeEvent });
const report = (type: string, value: unknown, index = 0) =>
  send('message', { data: JSON.stringify({ 'x-tiktok-player': true, type, value }) }, index);
const startPlaying = (index = 0) => report('onStateChange', 1, index);

const WAITS = 'autoplay=0&amp;rel=0"';
const STARTS = 'autoplay=1&amp;rel=0"';

test('a card is expanded by default and waits for a tap, without cookies', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  expect(screen.getByRole('button', { name: 'Hide video' })).toBeExpanded();
  expect(html()).toContain(`src="https://www.tiktok.com/player/v1/${lastId}?${WAITS}`);
  expect(props()).toMatchObject({
    source: { baseUrl: 'https://ge.forumclient.app/' },
    thirdPartyCookiesEnabled: false,
    allowsFullscreenVideo: true,
  });
  expect(props().incognito).toBeUndefined();
  expect(screen.queryByLabelText('Play video')).toBeNull();
});

test('the player is portrait and takes no more than its share of the window', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  expect(screen.getByTestId('tiktok-box')).toHaveStyle({ aspectRatio: 9 / 16 });
  expect(screen.getByTestId('collapsible-card-container')).toHaveStyle({
    maxWidth: Dimensions.get('window').height * 0.7 * (9 / 16),
  });
});

test('the loading indicator leaves with the end of the load', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  await send('loadEnd');
  expect(screen.queryByLabelText('Loading')).toBeNull();
});

describe('with automatic videos off', () => {
  beforeEach(() => settings.set('autoExpandTiktok', false));

  test('a tap expands the card and starts the video, and another collapses it', async () => {
    await renderWithProviders(<PostBody blocks={[video]} />);
    expect(frames()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Show video' })).toBeCollapsed();
    await fireEvent.press(screen.getByText('tiktok.com'));
    expect(html()).toContain(STARTS);
    expect(props().mediaPlaybackRequiresUserAction).toBe(false);
    await hide();
    expect(frames()).toHaveLength(0);
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  test('the icon button opens the browser and leaves the card alone', async () => {
    await renderWithProviders(<PostBody blocks={[video]} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Open in browser' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(video.url);
    expect(frames()).toHaveLength(0);
  });

  test('a card expanded by hand is still expanded after a remount, but waits', async () => {
    const { rerender } = await renderWithProviders(<PostBody blocks={[video]} />);
    await show();
    await rerender(<PostBody blocks={[]} />);
    await rerender(<PostBody blocks={[video]} />);
    expect(frames()).toHaveLength(1);
    expect(html()).toContain(WAITS);
  });

  test('a card expanded by hand waits after a return to the screen', async () => {
    await renderWithProviders(<PostBody blocks={[video]} />);
    await show();
    await act(async () => setScreenFocused(false));
    await act(async () => setScreenFocused(true));
    expect(html()).toContain(WAITS);
  });

  test('the same video in a quote expands separately', async () => {
    const quote: BlockNode = { type: 'quote', author: null, date: null, children: [video] };
    await renderWithProviders(<PostBody blocks={[video, quote]} />);
    await show(1);
    expect(frames()).toHaveLength(1);
  });
});

test('a card collapsed by hand stays collapsed after a remount, then starts by hand', async () => {
  const { rerender } = await renderWithProviders(<PostBody blocks={[video]} />);
  await hide();
  await rerender(<PostBody blocks={[]} />);
  await rerender(<PostBody blocks={[video]} />);
  expect(frames()).toHaveLength(0);
  await show();
  expect(html()).toContain(STARTS);
});

test('the setting moves the untouched cards at once but not the chosen ones', async () => {
  await renderWithProviders(<PostBody blocks={[video, video, video]} />);
  await hide(0);
  await hide(0);
  await show(1);
  // Now: hidden by hand, shown by hand, untouched.
  expect(frames()).toHaveLength(2);
  await act(() => settings.set('autoExpandTiktok', false));
  expect(frames()).toHaveLength(1);
  await act(() => settings.set('autoExpandTiktok', true));
  expect(frames()).toHaveLength(2);
  expect(html(0)).toContain(STARTS);
  expect(html(1)).toContain(WAITS);
});

test('leaving the screen or the app unloads the player and keeps its box', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  await startPlaying();
  expect(activePlayerId.get()).not.toBeNull();
  await act(async () => setScreenFocused(false));
  expect(frames()).toHaveLength(0);
  expect(activePlayerId.get()).toBeNull();
  expect(screen.getByTestId('tiktok-box')).toHaveStyle({ aspectRatio: 9 / 16 });
  await act(async () => setScreenFocused(true));
  expect(frames()).toHaveLength(1);

  const [, onChange] = jest.mocked(AppState.addEventListener).mock.calls.at(-1)!;
  await act(async () => onChange('background'));
  expect(frames()).toHaveLength(0);
  await act(async () => onChange('active'));
  expect(frames()).toHaveLength(1);
});

describe('one at a time', () => {
  test('a second TikTok video pauses the first without unloading it', async () => {
    await renderWithProviders(<PostBody blocks={[video, video]} />);
    await startPlaying(0);
    const first = activePlayerId.get();
    expect(injectJavaScript).not.toHaveBeenCalled();
    await startPlaying(1);
    expect(injectJavaScript).toHaveBeenCalledTimes(1);
    expect(injectJavaScript).toHaveBeenCalledWith(PAUSE_TIKTOK_SCRIPT);
    expect(frames()).toHaveLength(2);
    // The first one confirms the pause, which must not take the place of the second.
    const second = activePlayerId.get();
    await report('onStateChange', 2, 0);
    expect(second).not.toBe(first);
    expect(activePlayerId.get()).toBe(second);
  });

  test('a YouTube video pauses a TikTok one, which stops YouTube when it plays again', async () => {
    await renderWithProviders(<PostBody blocks={[video, youtube]} />);
    await startPlaying();
    await fireEvent.press(screen.getByLabelText('Play video'));
    expect(injectJavaScript).toHaveBeenCalledWith(PAUSE_TIKTOK_SCRIPT);
    expect(screen.getByTestId('embed-player')).toBeOnTheScreen();
    await startPlaying();
    expect(screen.queryByTestId('embed-player')).toBeNull();
    expect(frames()).toHaveLength(1);
  });

  test('a video that is not playing gets no command', async () => {
    await renderWithProviders(<PostBody blocks={[video, youtube]} />);
    await startPlaying();
    await report('onStateChange', 2);
    expect(activePlayerId.get()).toBeNull();
    await fireEvent.press(screen.getByLabelText('Play video'));
    expect(injectJavaScript).not.toHaveBeenCalled();
  });
});

test.each(['error', 'renderProcessGone', 'message'])(
  'a failure (%s) offers the browser, and the video is tried again after a remount',
  async (name) => {
    const { rerender } = await renderWithProviders(<PostBody blocks={[video]} />);
    const error = { errorCode: 1001, errorType: 'INVALID_VIDEO' };
    await send(name, {
      data: JSON.stringify({ 'x-tiktok-player': true, type: 'onPlayerError', value: error }),
    });
    expect(frames()).toHaveLength(0);
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Open in browser'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(video.url);
    await rerender(<PostBody blocks={[]} />);
    await rerender(<PostBody blocks={[video]} />);
    expect(frames()).toHaveLength(1);
  },
);

test('a refused autoplay leaves the player to the user', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  await report('onPlayerError', { errorCode: 3002, errorType: 'AUTOPLAY_ERROR' });
  await send('message', { data: 'nonsense' });
  expect(frames()).toHaveLength(1);
});

test('links open in the browser, and a page that got past the guard is replaced', async () => {
  await renderWithProviders(<PostBody blocks={[video]} />);
  await hide();
  await show();
  type Request = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];
  const url = 'https://www.tiktok.com/@some.user';
  expect(props().onShouldStartLoadWithRequest?.({ url } as Request)).toBe(false);
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(url);
  await send('openWindow', { targetUrl: `${url}?x=1` });
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(`${url}?x=1`);
  expect(html()).toContain(STARTS);
  await send('loadStart', { url });
  expect(frames()).toHaveLength(1);
  expect(html()).toContain(WAITS);
});

test('Back leaves the fullscreen of the player', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  await renderWithProviders(<PostBody blocks={[video]} />);
  await send('message', { data: FULLSCREEN_ON });
  const onBack = listen.mock.calls[0][1] as () => boolean;
  expect(onBack()).toBe(true);
  expect(injectJavaScript).toHaveBeenCalledWith(EXIT_FULLSCREEN_SCRIPT);
  listen.mockRestore();
});

test('a TikTok address without a numeric video keeps the plain card', async () => {
  await renderWithProviders(<PostBody blocks={[{ ...video, videoId: '12a' }]} />);
  expect(frames()).toHaveLength(0);
  expect(screen.getByLabelText('Open tiktok.com')).toBeOnTheScreen();
});
