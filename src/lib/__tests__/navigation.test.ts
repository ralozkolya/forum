import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

import { isAllowedUrl, openInBrowser } from '@/lib/navigation';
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
