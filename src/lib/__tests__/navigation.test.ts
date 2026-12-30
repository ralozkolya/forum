import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { isAllowedUrl, openInBrowser, openLink, openProfile } from '@/lib/navigation';
import { snackbarMessage } from '@/lib/store';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

test.each([
  ['https://forum.ge/?showtopic=1&view=getlastpost', false],
  ['https://forum.ge/?showtopic=1&view=getnewpost', false],
  ['https://forum.ge/?act=Print&client=printer&f=1&t=2', false],
  ['https://forum.ge/index.php?act=Search', false],
  ['https://forum.ge/?showtopic=1&st=15', true],
  ['https://example.com/?act=Search', true],
])('%s allowed: %s', (url, allowed) => {
  expect(isAllowedUrl(url)).toBe(allowed);
});

test('a disallowed url is not opened and the user is told', async () => {
  await openInBrowser('https://forum.ge/?act=Search');
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  expect(router.push).not.toHaveBeenCalled();
  expect(snackbarMessage.get()).not.toBeNull();
});

test('a link to a member opens the profile screen, not the browser', () => {
  openLink('https://forum.ge/?s=0123456789abcdef0123456789abcdef&amp;showuser=7');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/user/[id]', params: { id: '7' } });
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});

test('a profile opened by name passes the name on', () => {
  openProfile(7, 'nino');
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/user/[id]',
    params: { id: '7', name: 'nino' },
  });
});

// Only the app's own buttons lead to the forms, and so does nothing that a post contains.
test.each([
  'https://forum.ge/?act=Post&amp;CODE=02&amp;f=28&amp;t=5',
  'https://forum.ge/index.php?s=0123456789abcdef0123456789abcdef&act=Post&CODE=00&f=28',
  'https://forum.ge/?act=Post&CODE=08&f=28&t=5&p=6',
])('a posting link in a post opens nothing: %s', async (href) => {
  jest.clearAllMocks();
  snackbarMessage.set(null);
  await openLink(href);
  expect(router.push).not.toHaveBeenCalled();
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  expect(snackbarMessage.get()).not.toBeNull();
});

test('the same address on another site is a link like any other', async () => {
  jest.clearAllMocks();
  await openLink('https://example.com/?act=Post&CODE=02');
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1);
});

// Following one of them could delete a message.
test.each([
  'https://forum.ge/?act=Msg&amp;CODE=01',
  'https://forum.ge/?act=Msg&CODE=04&MID=7',
  'https://forum.ge/?CODE=05&amp;act=Msg&amp;MSID=5&amp;VID=in',
  'https://www.forum.ge/index.php?s=0123456789abcdef0123456789abcdef&act=msg&CODE=03&VID=in&MSID=5',
])('a messenger link in a post opens nothing: %s', async (href) => {
  jest.clearAllMocks();
  snackbarMessage.set(null);
  await openLink(href);
  expect(router.push).not.toHaveBeenCalled();
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  expect(snackbarMessage.get()).not.toBeNull();
});

// Only the app's own buttons may ask the forum to search.
test.each([
  'https://forum.ge/?act=Search',
  'https://forum.ge/?act=Search&amp;CODE=show&amp;searchid=0123456789abcdef0123456789abcdef',
  'https://forum.ge/?act=Search&CODE=getalluser&mid=7',
])('a search link in a post opens nothing: %s', async (href) => {
  jest.clearAllMocks();
  snackbarMessage.set(null);
  await openLink(href);
  expect(router.push).not.toHaveBeenCalled();
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  expect(snackbarMessage.get()).not.toBeNull();
});

test('a link in a post to the first unread post only opens the topic', async () => {
  await openLink('https://forum.ge/?showtopic=7&view=getnewpost');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/topic/[id]', params: { id: '7' } });
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});

describe('the browser on Android', () => {
  const mockBrowsers = jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync);
  const browsers = (preferredBrowserPackage?: string) => ({
    preferredBrowserPackage,
    browserPackages: [],
    servicePackages: [],
  });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.replaceProperty(Platform, 'OS', 'android');
    snackbarMessage.set(null);
  });
  afterEach(() => jest.restoreAllMocks());

  test.each(['https://forum.ge/?act=Reg&CODE=00', 'http://www.forum.ge/index.php?act=Reg'])(
    'is named for an address that this app also handles: %s',
    async (url) => {
      mockBrowsers.mockResolvedValue(browsers('com.android.chrome'));
      await openInBrowser(url);
      expect(jest.mocked(WebBrowser.openBrowserAsync).mock.calls).toEqual([
        [url, { browserPackage: 'com.android.chrome' }],
      ]);
      expect(snackbarMessage.get()).toBeNull();
    },
  );

  test('a forum address is not opened when no browser can be named', async () => {
    mockBrowsers.mockResolvedValue(browsers());
    await openInBrowser('https://forum.ge/?act=Reg&CODE=00');
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
    expect(snackbarMessage.get()).toBe('Could not open this link.');
  });

  test('is left to Android for other sites', async () => {
    await openInBrowser('https://forum.ge.example.com/');
    expect(mockBrowsers).not.toHaveBeenCalled();
    expect(jest.mocked(WebBrowser.openBrowserAsync).mock.calls).toEqual([
      ['https://forum.ge.example.com/'],
    ]);
    expect(snackbarMessage.get()).toBeNull();
  });
});
