import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useEffect, type ReactNode } from 'react';
import { MD3DarkTheme, MD3LightTheme, useTheme } from 'react-native-paper';
import type { WebViewProps } from 'react-native-webview';

import RootLayout from '@/app/_layout';
import SettingsScreen from '@/app/settings';
import { PostBody } from '@/components/body/PostBody';
import { settings, type Theme } from '@/lib/settings';
import { buildEmbed } from '@/lib/testing/builders';
import { chooseInDropdown, menuItems } from '@/lib/testing/menu';
import {
  applyRequestedScheme,
  restartWithPhoneScheme,
  setPhoneScheme,
} from '@/lib/testing/phoneScheme';

jest.mock('react-native/Libraries/Utilities/NativeAppearance', () => ({
  __esModule: true,
  default: jest.requireActual('@/lib/testing/phoneScheme').mockNativeAppearance,
}));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () =>
  jest.requireActual('react-native/Libraries/Utilities/useColorScheme'),
);
jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hide: jest.fn(),
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn(async () => {}) }));

let mockScreens: () => ReactNode;
jest.mock('expo-router', () => {
  const { mockRouter } = jest.requireActual('@/lib/testing/mockRouter');
  return {
    ...mockRouter,
    Stack: Object.assign(() => mockScreens(), mockRouter.Stack),
    DarkTheme: { dark: true, colors: {} },
    DefaultTheme: { dark: false, colors: {} },
    ThemeProvider: jest.fn(({ children }) => children),
  };
});

const tweet = buildEmbed({
  provider: 'twitter',
  url: 'https://twitter.com/user/status/123',
  videoId: null,
  isVideo: false,
});

let paperTheme: 'light' | 'dark';

function Screens() {
  const { dark } = useTheme();
  useEffect(() => {
    paperTheme = dark ? 'dark' : 'light';
  }, [dark]);
  return (
    <>
      <SettingsScreen />
      <PostBody blocks={[tweet]} />
    </>
  );
}
mockScreens = () => <Screens />;

const applyRequested = () => act(async () => applyRequestedScheme());
const changePhone = (scheme: 'light' | 'dark') => act(async () => setPhoneScheme(scheme));

async function choose(name: string) {
  await chooseInDropdown('Theme', name);
  await applyRequested();
}

function expectTheme(theme: 'light' | 'dark') {
  const { background } = (theme === 'dark' ? MD3DarkTheme : MD3LightTheme).colors;
  expect(paperTheme).toBe(theme);
  const { source } = screen.getByTestId('tweet-frame').props as WebViewProps;
  expect(source).toMatchObject({ html: expect.stringContaining(`{ theme: '${theme}'`) });
  expect(jest.mocked(ThemeProvider).mock.lastCall![0].value).toMatchObject({
    dark: theme === 'dark',
    colors: { background },
  });
  expect(SystemUI.setBackgroundColorAsync).toHaveBeenLastCalledWith(background);
}

beforeEach(async () => {
  jest.clearAllMocks();
  await settings.set('theme', 'system');
  restartWithPhoneScheme('light');
});
afterEach(() => jest.restoreAllMocks());

describe('in the running app', () => {
  beforeEach(async () => {
    await render(<RootLayout />);
    await applyRequested();
  });

  test('the phone is followed by default', async () => {
    expectTheme('light');
    await changePhone('dark');
    expectTheme('dark');
    await changePhone('light');
    expectTheme('light');
  });

  test('a chosen theme applies at once, is stored and ignores the phone', async () => {
    await choose('Dark');
    expectTheme('dark');
    expect(screen.getByLabelText('Theme')).toHaveAccessibilityValue({ text: 'Dark' });
    await waitFor(() => expect(menuItems()).toHaveLength(0));
    expect(JSON.parse((await AsyncStorage.getItem('settings'))!)).toMatchObject({ theme: 'dark' });
    await changePhone('dark');
    await changePhone('light');
    expectTheme('dark');

    await changePhone('dark');
    await choose('Light');
    expectTheme('light');
  });

  test('"System" hands control back', async () => {
    await choose('Dark');
    await choose('System');
    expectTheme('light');
    await changePhone('dark');
    expectTheme('dark');
  });
});

describe('at startup', () => {
  let load: (theme: Theme) => void;
  let themeWhenShown: typeof paperTheme | null;

  beforeEach(async () => {
    themeWhenShown = null;
    jest.mocked(SplashScreen.hide).mockImplementation(() => {
      themeWhenShown = paperTheme;
    });
    const loaded = new Promise<void>((resolve) => {
      load = (theme) => {
        settings.store.set({ ...settings.store.get(), theme });
        resolve();
      };
    });
    jest.spyOn(settings, 'hydrate').mockReturnValue(loaded);
  });

  test.each([
    ['dark', 'light', 'dark'],
    ['light', 'dark', 'light'],
    ['system', 'dark', 'dark'],
  ] as const)('stored %s on a %s phone is %s from the start', async (stored, phone, shown) => {
    restartWithPhoneScheme(phone);
    await render(<RootLayout />);
    expect(screen.getByTestId('startup-cover')).toBeOnTheScreen();
    expect(themeWhenShown).toBeNull();

    // Android has not answered yet when the app is uncovered.
    await act(async () => load(stored));
    expect(screen.queryByTestId('startup-cover')).toBeNull();
    expect(themeWhenShown).toBe(shown);
    await applyRequested();
    expectTheme(shown);
  });
});
