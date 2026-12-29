import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type LayoutRectangle,
} from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { WebView, type WebViewProps } from 'react-native-webview';

import {
  EXIT_FULLSCREEN_SCRIPT,
  FACEBOOK_SCRIPT,
  FULLSCREEN_OFF,
  FULLSCREEN_ON,
  PLAYER_ORIGIN,
  playerArea,
  playerHtml,
  playerNavigation,
  type EmbedPlayer,
} from '@/lib/embedPlayer';
import { withPluginWidth } from '@/lib/facebookVideo';
import { useStrings } from '@/lib/i18n';
import { openInBrowser } from '@/lib/navigation';
import { useSetting } from '@/lib/settings';
import type { EmbedProvider } from '@/models/types';

// Everything has to reach onShouldStartLoadWithRequest; WebView opens the rest in external apps.
const ORIGIN_WHITELIST = ['*'];

type PlayerSource = { uri: string } | { html: string; baseUrl: string };

const wrapped = (frame: Parameters<typeof playerHtml>[0]): PlayerSource => ({
  html: playerHtml(frame),
  baseUrl: `${PLAYER_ORIGIN}/`,
});

interface Props {
  player: EmbedPlayer;
  provider: EmbedProvider;
  url: string;
  // Must be stable: a new function restarts the effects that call it on cleanup.
  onStop: () => void;
}

export function EmbedPlayerView({ player, provider, url, onStop }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const [facebookSource, setFacebookSource] = useState<PlayerSource | null>(null);
  const facebookDirectPlay = useSetting('facebookDirectPlay');
  // Kept from the start: a later change of the setting must not restart a playing video.
  const [direct] = useState(facebookDirectPlay);
  const webView = useRef<WebView<object>>(null);

  // Runs on unmount too, which covers a row scrolled out of the list.
  useFocusEffect(useCallback(() => onStop, [onStop]));

  // Android WebView keeps playing sound after the app is left.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') onStop();
    });
    return () => subscription.remove();
  }, [onStop]);

  // The library does not handle Back in fullscreen, so it would leave the topic instead.
  useEffect(() => {
    if (!fullscreen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      webView.current?.injectJavaScript(EXIT_FULLSCREEN_SCRIPT);
      return true;
    });
    return () => subscription.remove();
  }, [fullscreen]);

  if (failed) {
    return (
      <View style={styles.failed}>
        <Text variant="bodyMedium" style={[styles.centered, { color: colors.onSurfaceVariant }]}>
          {strings.body.videoFailed}
        </Text>
        <Button onPress={() => void openInBrowser(url)}>{strings.openInBrowser}</Button>
      </View>
    );
  }

  const fail = () => {
    setFailed(true);
    setFullscreen(false);
  };

  const navigation = (target: string, isTopFrame?: boolean) =>
    playerNavigation(
      target,
      isTopFrame,
      facebookSource && 'uri' in facebookSource ? facebookSource.uri : undefined,
    );

  const webViewProps: WebViewProps = {
    originWhitelist: ORIGIN_WHITELIST,
    onShouldStartLoadWithRequest: ({ url: target, isTopFrame }) => {
      const decision = navigation(target, isTopFrame);
      if (decision === 'browser') void openInBrowser(target);
      return decision === 'allow';
    },
    onOpenWindow: ({ nativeEvent: { targetUrl } }) => {
      if (playerNavigation(targetUrl) === 'browser') void openInBrowser(targetUrl);
    },
    onLoadStart: ({ nativeEvent }) => {
      // Android lets a navigation through when JS takes over 250 ms to answer.
      if (navigation(nativeEvent.url) === 'browser') onStop();
    },
    onMessage: ({ nativeEvent: { data } }) => {
      if (data === FULLSCREEN_ON) setFullscreen(true);
      else if (data === FULLSCREEN_OFF) setFullscreen(false);
    },
    onError: fail,
    onRenderProcessGone: fail,
    allowsFullscreenVideo: true,
    mediaPlaybackRequiresUserAction: false,
    allowFileAccess: false,
    domStorageEnabled: true,
  };

  if (provider !== 'facebook') {
    return (
      <WebView
        {...webViewProps}
        ref={webView}
        testID="embed-player"
        style={styles.player}
        source={wrapped(player)}
      />
    );
  }

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setBox(layout);
    // Set once: a new address would restart the video, and the page follows later size changes.
    setFacebookSource((current) => {
      if (current) return current;
      const src = withPluginWidth(player.src, playerArea(layout, player.aspectRatio).width);
      return direct ? { uri: src } : wrapped({ src, aspectRatio: null });
    });
  };

  const modeProps: WebViewProps = direct
    ? {
        // Works only in the top document: a script cannot press play inside a foreign frame.
        injectedJavaScript: FACEBOOK_SCRIPT,
        onHttpError: fail,
        // The page has no viewport tag, so it would be laid out at desktop width and zoomed out.
        scalesPageToFit: false,
      }
    : {
        // Not incognito, which on Android clears the cookies of the whole app.
        thirdPartyCookiesEnabled: false,
      };

  return (
    <View testID="embed-player-box" style={styles.letterbox} onLayout={onLayout}>
      {box && facebookSource ? (
        <WebView
          {...webViewProps}
          {...modeProps}
          ref={webView}
          testID="embed-player"
          containerStyle={[styles.area, playerArea(box, player.aspectRatio)]}
          style={styles.player}
          source={facebookSource}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  player: { flex: 1, backgroundColor: '#000000' },
  letterbox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  // Undoes the container's own flex: 1, which would override the height.
  area: { flex: 0 },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  centered: { textAlign: 'center' },
});
