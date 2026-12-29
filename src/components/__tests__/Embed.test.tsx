import { act, fireEvent, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { AppState, BackHandler, Dimensions } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

import { fetchFacebookVideo } from '@/api/facebookVideo';
import { PostBody } from '@/components/body/PostBody';
import {
  EXIT_FULLSCREEN_SCRIPT,
  FACEBOOK_SCRIPT,
  FULLSCREEN_OFF,
  FULLSCREEN_ON,
} from '@/lib/embedPlayer';
import { settings } from '@/lib/settings';
import { activePlayerId } from '@/lib/store';
import { buildEmbed } from '@/lib/testing/builders';
import { setScreenFocused } from '@/lib/testing/mockRouter';
import { injectJavaScript } from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('@/api/facebookVideo', () => ({ fetchFacebookVideo: jest.fn() }));
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const youtube = buildEmbed();
const facebook = buildEmbed({
  provider: 'facebook',
  url: 'https://www.facebook.com/reel/12',
  videoId: null,
  width: 640,
  height: 360,
});
const POSTER = 'https://cdn.example/poster.jpg';
const mockVideo = jest.mocked(fetchFacebookVideo);

beforeEach(async () => {
  await settings.set('facebookDirectPlay', true);
  jest.clearAllMocks();
  mockVideo.mockResolvedValue({ aspectRatio: 0.5, posterUrl: POSTER });
  setScreenFocused(true);
});

const players = () => screen.queryAllByTestId('embed-player');
const props = () => screen.getByTestId('embed-player').props as WebViewProps;
const play = (index = 0) => fireEvent.press(screen.getAllByLabelText('Play video')[index]);
const send = (name: string, nativeEvent: object = {}) =>
  fireEvent(screen.getByTestId('embed-player'), name, { nativeEvent });

test('a tap on the placeholder starts the player in the same box', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  expect(screen.getByTestId('embed-thumbnail')).toBeOnTheScreen();
  expect(players()).toHaveLength(0);
  await play();
  expect(players()).toHaveLength(1);
  expect(screen.queryByLabelText('Play video')).toBeNull();
  expect(props()).toMatchObject({
    source: {
      html: expect.stringContaining('youtube-nocookie.com/embed/aB3dE6gH9jK'),
      baseUrl: 'https://ge.forumclient.app/',
    },
    mediaPlaybackRequiresUserAction: false,
    allowsFullscreenVideo: true,
  });
  expect(props().injectedJavaScript).toBeUndefined();
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  expect(mockVideo).not.toHaveBeenCalled();
});

const layOut = (width: number, height: number) =>
  fireEvent(screen.getByTestId('embed-player-box'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });

test('a Facebook card takes the shape and the poster of the video', async () => {
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  expect(await screen.findByTestId('embed-thumbnail')).toHaveProp('source', [{ uri: POSTER }]);
  expect(screen.getByTestId('embed-box')).toHaveStyle({ aspectRatio: 0.5 });
  // A tall video narrows the whole card, so that the box is never wider than the video.
  expect(screen.getByTestId('embed-card-container')).toHaveStyle({
    maxWidth: Dimensions.get('window').height * 0.7 * 0.5,
  });
  expect(mockVideo).toHaveBeenCalledWith(facebook.url, expect.anything());
});

test('a remounted Facebook card has its shape at once and does not ask again', async () => {
  const { rerender } = await renderWithProviders(<PostBody blocks={[facebook]} />);
  await screen.findByTestId('embed-thumbnail');
  await rerender(<PostBody blocks={[]} />);
  expect(screen.queryByTestId('embed-box')).toBeNull();
  await rerender(<PostBody blocks={[facebook]} />);
  expect(screen.getByTestId('embed-box')).toHaveStyle({ aspectRatio: 0.5 });
  expect(mockVideo).toHaveBeenCalledTimes(1);
});

test('a Facebook card without metadata keeps the posted frame and still plays', async () => {
  mockVideo.mockRejectedValue(new Error('offline'));
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  expect(screen.queryByTestId('embed-thumbnail')).toBeNull();
  expect(screen.getByTestId('embed-box')).toHaveStyle({ aspectRatio: 640 / 360 });
  await play();
  await layOut(320, 180);
  expect(props().source).toEqual({ uri: expect.stringMatching(/&width=320$/) });
});

test('Facebook gets its page as the top document at the width of the video', async () => {
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  await screen.findByTestId('embed-thumbnail');
  await play();
  expect(players()).toHaveLength(0);
  await layOut(360, 500);
  const { source } = props();
  const uri = (source as { uri: string }).uri;
  expect(uri).toMatch(/^https:\/\/www\.facebook\.com\/plugins\/video\.php\?href=https%3A%2F%2F/);
  expect(uri).toMatch(/&width=250$/);
  expect(props()).toMatchObject({
    injectedJavaScript: FACEBOOK_SCRIPT,
    scalesPageToFit: false,
    mediaPlaybackRequiresUserAction: false,
  });
  expect(screen.getByTestId('embed-player').props.containerStyle).toContainEqual({
    width: 250,
    height: 500,
  });

  await layOut(400, 600);
  expect(props().source).toBe(source);

  await send('loadStart', { url: uri });
  expect(players()).toHaveLength(1);
  await send('loadStart', { url: 'https://www.facebook.com/login' });
  expect(players()).toHaveLength(0);
});

test('with one-tap playback off, Facebook is framed, without cookies or a script', async () => {
  await settings.set('facebookDirectPlay', false);
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  await screen.findByTestId('embed-thumbnail');
  await play();
  await layOut(360, 500);
  const { source } = props();
  expect(source).toEqual({
    html: expect.stringMatching(
      /<iframe src="https:\/\/www\.facebook\.com\/plugins\/video\.php\?[^"]*&amp;width=250"/,
    ),
    baseUrl: 'https://ge.forumclient.app/',
  });
  expect(props().thirdPartyCookiesEnabled).toBe(false);
  expect(props().injectedJavaScript).toBeUndefined();
  expect(props().incognito).toBeUndefined();
  expect(screen.getByTestId('embed-player').props.containerStyle).toContainEqual({
    width: 250,
    height: 500,
  });

  await layOut(400, 600);
  expect(props().source).toBe(source);

  // The frame's page has no business becoming the top document here.
  const { url } = facebook;
  await send('loadStart', {
    url: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}`,
  });
  expect(players()).toHaveLength(0);
});

test('changing the setting leaves a started player alone and applies to the next one', async () => {
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  await screen.findByTestId('embed-thumbnail');
  await play();
  await layOut(360, 500);
  const { source } = props();
  await act(() => settings.set('facebookDirectPlay', false));
  expect(props().source).toBe(source);
  expect(props().injectedJavaScript).toBe(FACEBOOK_SCRIPT);

  await act(async () => activePlayerId.set(null));
  await play();
  await layOut(360, 500);
  expect(props().source).toHaveProperty('html');
});

test('an error page from Facebook offers the browser instead', async () => {
  await renderWithProviders(<PostBody blocks={[facebook]} />);
  await play();
  await layOut(360, 500);
  await send('httpError', { statusCode: 500 });
  expect(screen.getByText('This video could not be played here.')).toBeOnTheScreen();
});

test('only the icon button leaves the app', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await fireEvent.press(screen.getByText('youtube.com'));
  expect(players()).toHaveLength(0);
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Open in browser'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(youtube.url);
  expect(players()).toHaveLength(0);
});

test('starting the same video in another card resets the first', async () => {
  await renderWithProviders(<PostBody blocks={[youtube, youtube]} />);
  await play(0);
  const first = activePlayerId.get();
  expect(players()).toHaveLength(1);
  await play(0);
  expect(players()).toHaveLength(1);
  expect(screen.getAllByLabelText('Play video')).toHaveLength(1);
  expect(activePlayerId.get()).not.toBe(first);
});

test('leaving the screen stops the player', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  await act(async () => setScreenFocused(false));
  expect(players()).toHaveLength(0);
  await act(async () => setScreenFocused(true));
  expect(players()).toHaveLength(0);
});

test('unmounting forgets the player', async () => {
  const { unmount } = await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  expect(activePlayerId.get()).not.toBeNull();
  await unmount();
  expect(activePlayerId.get()).toBeNull();
});

test('leaving the app stops the player', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  const [, onChange] = jest.mocked(AppState.addEventListener).mock.calls.at(-1)!;
  await act(async () => onChange('active'));
  expect(players()).toHaveLength(1);
  await act(async () => onChange('background'));
  expect(players()).toHaveLength(0);
});

test('links out of the player open in the browser', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  type Request = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];
  const allows = (url: string) => props().onShouldStartLoadWithRequest?.({ url } as Request);
  expect(allows('https://www.youtube.com/watch?v=1')).toBe(false);
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://www.youtube.com/watch?v=1');
  await send('openWindow', { targetUrl: 'https://www.youtube.com/watch?v=2' });
  expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith('https://www.youtube.com/watch?v=2');
  expect(allows('intent://x')).toBe(false);
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(2);
  expect(players()).toHaveLength(1);
});

test('a page that got past the guard ends the player', async () => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  await send('loadStart', { url: 'https://ge.forumclient.app/' });
  expect(players()).toHaveLength(1);
  await send('loadStart', { url: 'https://www.youtube.com/' });
  expect(players()).toHaveLength(0);
});

test.each(['error', 'renderProcessGone'])('%s offers the browser instead', async (name) => {
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  await send(name);
  expect(players()).toHaveLength(0);
  expect(screen.getByText('This video could not be played here.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Open in browser'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(youtube.url);
});

test('Back leaves fullscreen before it leaves the topic', async () => {
  const remove = jest.fn();
  const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
  await renderWithProviders(<PostBody blocks={[youtube]} />);
  await play();
  expect(listen).not.toHaveBeenCalled();
  await send('message', { data: FULLSCREEN_ON });
  const onBack = listen.mock.calls[0][1] as () => boolean;
  expect(onBack()).toBe(true);
  expect(injectJavaScript).toHaveBeenCalledWith(EXIT_FULLSCREEN_SCRIPT);
  await send('message', { data: FULLSCREEN_OFF });
  expect(remove).toHaveBeenCalled();
  listen.mockRestore();
});

test('embeds without a player open the browser from the whole card', async () => {
  const post = { ...facebook, url: 'https://www.facebook.com/x', isVideo: false };
  await renderWithProviders(<PostBody blocks={[post]} />);
  expect(screen.queryByLabelText('Play video')).toBeNull();
  await fireEvent.press(screen.getByText('facebook.com'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.facebook.com/x');
});
