import { act, render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';

import RootLayout from '@/app/_layout';
import { SETTINGS_TIMEOUT_MS } from '@/hooks/useSettingsReady';
import { settings } from '@/lib/settings';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hide: jest.fn(),
}));
jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const theme = { colors: {} };
  return {
    Stack: Object.assign(
      jest.fn(() => createElement(View, { testID: 'navigator' })),
      { Screen: () => null },
    ),
    DarkTheme: theme,
    DefaultTheme: theme,
    ThemeProvider: jest.fn(({ children }) => children),
  };
});

let finishLoading: () => void;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.mocked(SplashScreen.hide).mockClear();
  jest
    .spyOn(settings, 'hydrate')
    .mockReturnValue(new Promise((resolve) => (finishLoading = resolve)));
  await render(<RootLayout />);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function expectHidden() {
  expect(screen.getByTestId('navigator')).toBeOnTheScreen();
  expect(screen.getByTestId('startup-cover')).toBeOnTheScreen();
  expect(SplashScreen.hide).not.toHaveBeenCalled();
}

function expectShown() {
  expect(screen.getByTestId('navigator')).toBeOnTheScreen();
  expect(screen.queryByTestId('startup-cover')).toBeNull();
  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
}

test('the app stays hidden until the settings are loaded', async () => {
  expectHidden();
  await act(async () => finishLoading());
  expectShown();
});

test('storage that never answers does not keep it hidden', async () => {
  await act(() => jest.advanceTimersByTime(SETTINGS_TIMEOUT_MS - 1));
  expectHidden();
  await act(() => jest.advanceTimersByTime(1));
  expectShown();
});
