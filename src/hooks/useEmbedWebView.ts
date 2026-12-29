import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';
import type { WebView, WebViewProps } from 'react-native-webview';

import {
  EXIT_FULLSCREEN_SCRIPT,
  FULLSCREEN_OFF,
  FULLSCREEN_ON,
  playerNavigation,
} from '@/lib/embedPlayer';
import { openInBrowser } from '@/lib/navigation';

// Everything has to reach onShouldStartLoadWithRequest; WebView opens the rest in external apps.
const ORIGIN_WHITELIST = ['*'];

// The list scrolls, never the embed; a page zoomed in by a pinch would scroll by itself.
export const FIXED_PAGE_PROPS: WebViewProps = {
  scrollEnabled: false,
  overScrollMode: 'never',
  setBuiltInZoomControls: false,
};

interface Options {
  // Set when that page is the top document itself.
  pluginUrl?: string;
  // Another page got into the WebView, which has to be removed or replaced.
  onEscape: () => void;
  onFail: () => void;
  onMessage?: (data: string) => void;
}

// What every embedded page needs: links that leave for the browser, and fullscreen.
export function useEmbedWebView({ pluginUrl, onEscape, onFail, onMessage }: Options) {
  const webViewRef = useRef<WebView<object>>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // The library does not handle Back in fullscreen, so it would leave the topic instead.
  useEffect(() => {
    if (!fullscreen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      webViewRef.current?.injectJavaScript(EXIT_FULLSCREEN_SCRIPT);
      return true;
    });
    return () => subscription.remove();
  }, [fullscreen]);

  const fail = () => {
    setFullscreen(false);
    onFail();
  };

  const webViewProps: WebViewProps = {
    originWhitelist: ORIGIN_WHITELIST,
    onShouldStartLoadWithRequest: ({ url, isTopFrame }) => {
      const decision = playerNavigation(url, isTopFrame, pluginUrl);
      if (decision === 'browser') void openInBrowser(url);
      return decision === 'allow';
    },
    onOpenWindow: ({ nativeEvent: { targetUrl } }) => {
      if (playerNavigation(targetUrl) === 'browser') void openInBrowser(targetUrl);
    },
    onLoadStart: ({ nativeEvent }) => {
      // Android lets a navigation through when JS takes over 250 ms to answer.
      if (playerNavigation(nativeEvent.url, undefined, pluginUrl) === 'browser') onEscape();
    },
    onMessage: ({ nativeEvent: { data } }) => {
      if (data === FULLSCREEN_ON) setFullscreen(true);
      else if (data === FULLSCREEN_OFF) setFullscreen(false);
      else onMessage?.(data);
    },
    onError: fail,
    onRenderProcessGone: fail,
    allowsFullscreenVideo: true,
    allowFileAccess: false,
    domStorageEnabled: true,
  };

  return { webViewRef, webViewProps, fail };
}
