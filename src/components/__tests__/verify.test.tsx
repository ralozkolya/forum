import { useQuery } from '@tanstack/react-query';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { browserSession } from '@/api/session';
import VerifyScreen from '@/app/verify';
import { setRouteParams } from '@/lib/testing/mockRouter';
import {
  BROWSER_USER_AGENT,
  CHALLENGE,
  webViewAllows,
  webViewEvent,
  webViewProps,
  webViewReports,
} from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';
import { ForumError } from '@/models/types';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const TOPIC = 'https://forum.ge/?showtopic=5&st=0';

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  setRouteParams({ url: TOPIC });
});

test('loads the blocked page without loosening the web view', async () => {
  await renderWithProviders(<VerifyScreen />);
  expect(webViewProps()).toMatchObject({
    source: { uri: TOPIC },
    setSupportMultipleWindows: false,
    allowFileAccess: false,
    domStorageEnabled: true,
    thirdPartyCookiesEnabled: true,
  });
  expect(webViewProps()).not.toHaveProperty('userAgent');
  expect(webViewProps()).not.toHaveProperty('incognito');
});

test('a disallowed start page falls back to the homepage', async () => {
  setRouteParams({ url: 'https://forum.ge/?act=Search' });
  await renderWithProviders(<VerifyScreen />);
  expect(webViewProps().source).toEqual({ uri: 'https://forum.ge/' });
});

test('after the check, stores the User-Agent, closes and repeats only failed queries', async () => {
  const good = jest.fn(async () => 'data');
  const bad = jest.fn(async () => {
    throw new ForumError('blocked', 'x');
  });
  function Queries() {
    useQuery({ queryKey: ['good'], queryFn: good });
    useQuery({ queryKey: ['bad'], queryFn: bad });
    return <VerifyScreen />;
  }
  await renderWithProviders(<Queries />);
  await waitFor(() => expect(bad).toHaveBeenCalledTimes(1));

  await webViewReports(CHALLENGE);
  await webViewReports({}, 'https://ads.example.com');
  expect(router.back).not.toHaveBeenCalled();
  expect(browserSession.userAgent()).toBeNull();

  await webViewReports();
  await webViewReports();
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(browserSession.userAgent()).toBe(BROWSER_USER_AGENT);
  expect(browserSession.isRecentlyVerified()).toBe(true);
  expect(await screen.findByText('Check passed. Reloading.')).toBeOnTheScreen();
  await waitFor(() => expect(bad).toHaveBeenCalledTimes(2));
  expect(good).toHaveBeenCalledTimes(1);
});

test('closes to Home when nothing is underneath', async () => {
  jest.mocked(router.canGoBack).mockReturnValueOnce(false);
  await renderWithProviders(<VerifyScreen />);
  await fireEvent.press(screen.getByLabelText('Close'));
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(browserSession.userAgent()).toBeNull();
});

test('shows progress until the page has loaded', async () => {
  await renderWithProviders(<VerifyScreen />);
  expect(screen.getByLabelText('Loading')).toBeOnTheScreen();
  await webViewEvent('loadEnd');
  expect(screen.queryByLabelText('Loading')).toBeNull();
});

test('a load error can be retried', async () => {
  await renderWithProviders(<VerifyScreen />);
  await webViewEvent('error');
  expect(screen.queryByTestId('verify-webview')).toBeNull();
  await fireEvent.press(screen.getByText('Retry'));
  expect(webViewProps().source).toEqual({ uri: TOPIC });
});

test('only the top frame is kept on allowed forum pages', async () => {
  await renderWithProviders(<VerifyScreen />);
  expect(webViewAllows('https://forum.ge/?showtopic=5&__cf_chl_tk=x')).toBe(true);
  expect(webViewAllows('https://www.forum.ge/')).toBe(true);
  for (const url of [
    'https://example.com/',
    'http://forum.ge/',
    'https://forum.ge/?act=Search',
    'intent://x#Intent;scheme=market;end',
    'about:blank',
  ]) {
    expect(webViewAllows(url)).toBe(false);
  }
  expect(webViewAllows('https://challenges.cloudflare.com/turnstile', false)).toBe(true);
  expect(webViewAllows('about:srcdoc', false)).toBe(true);
});

test('a foreign page that loads anyway is taken down', async () => {
  await renderWithProviders(<VerifyScreen />);
  await webViewEvent('loadStart', TOPIC);
  expect(screen.getByTestId('verify-webview')).toBeOnTheScreen();
  await webViewEvent('loadStart', 'https://example.com/');
  expect(screen.queryByTestId('verify-webview')).toBeNull();
});
