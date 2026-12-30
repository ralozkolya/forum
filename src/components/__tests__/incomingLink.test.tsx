import { act, render, screen } from '@testing-library/react-native';
import * as Linking from 'expo-linking';
import { ExpoRoot, router, usePathname } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import type { ComponentProps } from 'react';
import { Text } from 'react-native';

import * as nativeIntent from '@/app/+native-intent';
import * as rootLayout from '@/app/_layout';
import * as home from '@/app/index';
import { snackbarMessage } from '@/lib/store';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('@/hooks/useHome', () => ({ useHome: () => ({ data: { categories: [] } }) }));

const REGISTRATION = 'https://forum.ge/?act=Reg&CODE=00&x=%26%25';
const TOPIC = 'https://forum.ge/?showtopic=5&st=30';

const Page = () => <Text testID="page">{usePathname()}</Text>;

// The app's own layout, home screen and link handling, run by the real router.
const files: Record<string, unknown> = {
  './+native-intent.ts': nativeIntent,
  './_layout.tsx': rootLayout,
  './index.tsx': home,
  './topic/[id].tsx': { default: Page },
  './compose.tsx': { default: Page },
  './verify.tsx': { default: Page },
};
const context = Object.assign((file: string) => files[file], {
  keys: () => Object.keys(files),
  resolve: (file: string) => file,
  id: 'app',
}) as unknown as ComponentProps<typeof ExpoRoot>['context'];

let receive: (url: string) => Promise<void>;

async function launch(url: string) {
  jest.spyOn(Linking, 'getLinkingURL').mockReturnValue(url);
  jest.spyOn(Linking, 'addEventListener').mockImplementation((_type, listener) => {
    receive = (next) =>
      act(async () => (listener as (event: { url: string }) => void)({ url: next }));
    return { remove: () => {} } as ReturnType<typeof Linking.addEventListener>;
  });
  await render(<ExpoRoot context={context} />);
}

const back = () => act(async () => router.back());
const openedInBrowser = () =>
  jest.mocked(WebBrowser.openBrowserAsync).mock.calls.map(([url]) => url);

function expectHome() {
  expect(screen.getByLabelText('Open menu')).toBeOnTheScreen();
  expect(screen.queryByTestId('page')).toBeNull();
}

beforeEach(() => {
  jest.mocked(WebBrowser.openBrowserAsync).mockClear();
  snackbarMessage.set(null);
});
afterEach(() => jest.restoreAllMocks());

test('Back leads home from a topic that the app was started with', async () => {
  await launch(TOPIC);
  expect(screen.getByTestId('page')).toHaveTextContent('/topic/5');
  await back();
  expectHome();
  expect(router.canGoBack()).toBe(false);
  expect(openedInBrowser()).toEqual([]);
});

test('a page the app has no screen for opens in the browser once', async () => {
  await launch(REGISTRATION);
  expectHome();
  expect(openedInBrowser()).toEqual([REGISTRATION]);

  await receive(TOPIC);
  await back();
  await screen.rerender(<ExpoRoot context={context} />);
  expectHome();
  expect(openedInBrowser()).toEqual([REGISTRATION]);
});

test('every such link opens while the home screen is already shown', async () => {
  await launch('forumclient:///');
  expect(openedInBrowser()).toEqual([]);
  await receive(REGISTRATION);
  await receive(REGISTRATION);
  expect(openedInBrowser()).toEqual([REGISTRATION, REGISTRATION]);
  expect(router.canGoBack()).toBe(false);
});

test.each(['https://forum.ge/?act=Post&CODE=02&f=1&t=2', 'https://forum.ge/?act=Msg&CODE=01'])(
  "a member's page opens in the browser too: %s",
  async (url) => {
    await launch(url);
    expectHome();
    expect(openedInBrowser()).toEqual([url]);
    expect(snackbarMessage.get()).toBeNull();
  },
);

test.each(['forumclient://compose?link=1', 'forumclient://?link=https%3A%2F%2Fforum.ge%2F%3Fact%3DReg'])(
  'another app cannot reach other screens with %s',
  async (url) => {
    await launch(url);
    expectHome();
    await receive(url);
    expectHome();
    expect(openedInBrowser()).toEqual([]);
  },
);
