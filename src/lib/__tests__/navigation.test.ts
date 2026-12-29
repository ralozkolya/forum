import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { isAllowedUrl, openInBrowser, openLink, openProfile } from '@/lib/navigation';
import { snackbarMessage } from '@/lib/store';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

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

// Only the search screens may ask the forum to search.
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
