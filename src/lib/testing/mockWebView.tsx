import { fireEvent, screen } from '@testing-library/react-native';
import { useImperativeHandle, type Ref } from 'react';
import { View } from 'react-native';
import type { WebViewProps } from 'react-native-webview';

const TEST_ID = 'verify-webview';

export const injectJavaScript = jest.fn();

// Stands in for react-native-webview: a plain view that keeps the props for tests to call.
function MockWebView({ ref, ...props }: WebViewProps & { ref?: Ref<unknown> }) {
  useImperativeHandle(ref, () => ({ injectJavaScript }));
  return <View {...(props as object)} />;
}

export const mockWebView = { WebView: MockWebView };

export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36';

export const webViewProps = () => screen.getByTestId(TEST_ID).props as WebViewProps;

const event = (nativeEvent: object) => ({ nativeEvent });

export const pageReport = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    href: 'https://forum.ge/',
    title: 'Forum',
    userAgent: BROWSER_USER_AGENT,
    challenge: false,
    forum: true,
    ...overrides,
  });

export const CHALLENGE = { title: 'Just a moment...', challenge: true, forum: false };

export async function webViewReports(overrides?: Record<string, unknown>, url = 'https://forum.ge') {
  await fireEvent(screen.getByTestId(TEST_ID), 'message', event({ url, data: pageReport(overrides) }));
}

export async function webViewEvent(name: 'loadStart' | 'loadEnd' | 'error', url = 'https://forum.ge/') {
  await fireEvent(screen.getByTestId(TEST_ID), name, event({ url }));
}

export function webViewAllows(url: string, isTopFrame = true): boolean | undefined {
  const { onShouldStartLoadWithRequest } = webViewProps();
  type Request = Parameters<NonNullable<typeof onShouldStartLoadWithRequest>>[0];
  return onShouldStartLoadWithRequest?.({ url, isTopFrame } as Request);
}

