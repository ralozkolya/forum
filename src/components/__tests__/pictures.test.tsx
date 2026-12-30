import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import type { ComponentProps, ReactElement } from 'react';
import { Button } from 'react-native';

import { fetchEmoticons } from '@/api/posting';
import { browserSession } from '@/api/session';
import { PostBody } from '@/components/body/PostBody';
import { MemberAvatar } from '@/components/MemberAvatar';
import { EmoticonDialog } from '@/components/posting/EmoticonDialog';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { viewerImageUrl } from '@/lib/store';
import { CHALLENGED, installPictureSite, PICTURE_URI } from '@/lib/testing/pictureSite';
import { renderWithProviders } from '@/lib/testing/render';
import type { BlockNode } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('@/api/posting', () => ({ fetchEmoticons: jest.fn() }));
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-image', () => {
  const { View } = jest.requireActual('react-native');
  return { Image: (props: object) => <View testID="picture" {...props} /> };
});

const UA = 'Mozilla/5.0 (Linux; Android 16; wv) Chrome/143.0.0.0';
const CODE = ':lol:';
const RECOVERED = { uri: PICTURE_URI };

let site: ReturnType<typeof installPictureSite>;
let count = 0;
let url = '';

beforeEach(() => {
  site = installPictureSite();
  // What is known about an address outlives a test.
  url = `https://forum.ge/html/emoticons/${++count}.gif`;
});

const passCheck = () => act(() => browserSession.set(UA));
const emoticons = (...addresses: string[]): BlockNode => ({
  type: 'paragraph',
  children: addresses.map((address) => ({ type: 'emoticon', code: CODE, url: address })),
});
const postImage = (address: string): BlockNode => ({
  type: 'image',
  url: address,
  width: null,
  height: null,
  linkUrl: null,
  attachment: false,
});
const picture = () => screen.getByTestId('picture');
const failToLoad = (element = picture()) =>
  fireEvent(element, 'error', { nativeEvent: { error: 'failed' } });

test('an emoticon is loaded directly, without a request of the app', async () => {
  await renderWithProviders(<PostBody blocks={[emoticons(url)]} />);
  expect(picture()).toHaveProp('source', { uri: url });
  await passCheck();
  expect(picture()).toHaveProp('source', { uri: url });
  expect(site.requests).toEqual([]);
});

test('an emoticon that fails is fetched like a page, showing its code meanwhile', async () => {
  const release = site.hold();
  await renderWithProviders(<PostBody blocks={[emoticons(url)]} />);
  await failToLoad();
  expect(screen.getByText(CODE)).toBeOnTheScreen();
  expect(screen.queryByTestId('picture')).toBeNull();
  await act(async () => release());
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
  expect(screen.queryByText(CODE)).toBeNull();
  expect(site.requests).toHaveLength(1);
});

test('the same emoticon twice is fetched once, and later at hand at once', async () => {
  const { unmount } = await renderWithProviders(<PostBody blocks={[emoticons(url, url)]} />);
  const [first, second] = screen.getAllByTestId('picture');
  await failToLoad(first);
  await failToLoad(second);
  await waitFor(() => expect(screen.getAllByTestId('picture')).toHaveLength(2));
  for (const shown of screen.getAllByTestId('picture')) {
    expect(shown).toHaveProp('source', RECOVERED);
  }
  await unmount();
  await renderWithProviders(<PostBody blocks={[emoticons(url)]} />);
  expect(picture()).toHaveProp('source', RECOVERED);
  expect(site.requests).toHaveLength(1);
});

test('an emoticon shows its code until the browser check is passed', async () => {
  site.answer = CHALLENGED;
  const ui = <PostBody blocks={[emoticons(url)]} />;
  const { rerender } = await renderWithProviders(ui);
  await failToLoad();
  await waitFor(() => expect(site.requests).toHaveLength(1));
  await rerender(<PostBody blocks={[emoticons(url)]} />);
  expect(screen.getByText(CODE)).toBeOnTheScreen();
  expect(site.requests).toHaveLength(1);

  site.answer = {};
  await passCheck();
  expect(picture()).toHaveProp('source', { uri: url });
  await failToLoad();
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
  expect(site.requests).toHaveLength(2);
  expect(site.requests[1].init.headers).toMatchObject({ 'User-Agent': UA });
});

test('a fetched picture that cannot be drawn is given up', async () => {
  await renderWithProviders(<PostBody blocks={[emoticons(url)]} />);
  await failToLoad();
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
  await failToLoad();
  expect(screen.getByText(CODE)).toBeOnTheScreen();
  expect(site.requests).toHaveLength(1);
});

test('a refresh tries failed pictures again', async () => {
  site.answer = CHALLENGED;
  function Screen() {
    const { onRefresh } = useManualRefresh(async () => {});
    return (
      <>
        <Button title="Refresh" onPress={onRefresh} />
        <PostBody blocks={[emoticons(url)]} />
      </>
    );
  }
  await renderWithProviders(<Screen />);
  await failToLoad();
  await waitFor(() => expect(site.requests).toHaveLength(1));
  await fireEvent.press(screen.getByText('Refresh'));
  expect(picture()).toHaveProp('source', { uri: url });
});

function fakeNavigation() {
  const listeners = new Set<() => void>();
  const addListener = (_: 'focus', listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  type Navigation = ComponentProps<typeof NavigationContext>['value'];
  return {
    listeners,
    focus: () => act(() => listeners.forEach((listener) => listener())),
    within: (ui: ReactElement) => (
      <NavigationContext value={{ addListener } as unknown as Navigation}>{ui}</NavigationContext>
    ),
  };
}

test('a failed picture is tried again when its screen is shown again', async () => {
  const navigation = fakeNavigation();
  site.answer = CHALLENGED;
  await renderWithProviders(navigation.within(<PostBody blocks={[emoticons(url)]} />));
  expect(navigation.listeners.size).toBe(0);
  await failToLoad();
  await waitFor(() => expect(site.requests).toHaveLength(1));
  site.answer = {};
  await navigation.focus();
  expect(picture()).toHaveProp('source', { uri: url });
  await failToLoad();
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
  expect(navigation.listeners.size).toBe(0);
});

test('an avatar that fails is fetched as well', async () => {
  site.answer = CHALLENGED;
  await renderWithProviders(<MemberAvatar url={url} size={40} />);
  await failToLoad();
  await waitFor(() => expect(site.requests).toHaveLength(1));
  expect(screen.queryByTestId('picture')).toBeNull();
  site.answer = {};
  await passCheck();
  await failToLoad();
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
});

test('another avatar in the same place starts anew', async () => {
  site.answer = CHALLENGED;
  const { rerender } = await renderWithProviders(<MemberAvatar url={url} size={40} />);
  await failToLoad();
  await waitFor(() => expect(site.requests).toHaveLength(1));
  await rerender(<MemberAvatar url={`${url}.png`} size={40} />);
  expect(picture()).toHaveProp('source', { uri: `${url}.png` });
});

test('an emoticon of the picker that fails is fetched as well', async () => {
  const emoticon = { code: CODE, url };
  jest.mocked(fetchEmoticons).mockResolvedValue([emoticon]);
  const form = { emoticons: [emoticon], emoticonsUrl: null };
  await renderWithProviders(
    <EmoticonDialog form={form} onDismiss={jest.fn()} onChoose={jest.fn()} />,
  );
  await failToLoad(await screen.findByTestId('picture'));
  await waitFor(() => expect(picture()).toHaveProp('source', RECOVERED));
  expect(site.requests.map((request) => request.url)).toEqual([url]);
});

test('a picture in a post and its full-screen view share what was fetched', async () => {
  const release = site.hold();
  await renderWithProviders(<PostBody blocks={[postImage(url)]} />);
  await failToLoad(screen.getByTestId('body-image'));
  // Not reported as failed while there is still a chance.
  expect(screen.getByTestId('body-image')).toHaveProp('source', null);
  await act(async () => release());
  await waitFor(() => expect(screen.getByTestId('body-image')).toHaveProp('source', RECOVERED));
  await act(() => viewerImageUrl.set(url));
  expect(screen.getByTestId('viewer-image')).toHaveProp('source', RECOVERED);
  await act(() => viewerImageUrl.set(null));
  expect(site.requests).toHaveLength(1);
});

test('a picture that fails in the full-screen view is fetched as well', async () => {
  await renderWithProviders(<PostBody blocks={[]} />);
  await act(() => viewerImageUrl.set(url));
  await failToLoad(screen.getByTestId('viewer-image'));
  await waitFor(() => expect(screen.getByTestId('viewer-image')).toHaveProp('source', RECOVERED));
  await act(() => viewerImageUrl.set(null));
  expect(site.requests.map((request) => request.url)).toEqual([url]);
});

test('a failed picture of another host gets no further request', async () => {
  await renderWithProviders(<PostBody blocks={[postImage('https://img.example/a.jpg')]} />);
  await failToLoad(screen.getByTestId('body-image'));
  expect(screen.queryByTestId('body-image')).toBeNull();
  await passCheck();
  expect(screen.queryByTestId('body-image')).toBeNull();
  expect(site.requests).toEqual([]);
});
