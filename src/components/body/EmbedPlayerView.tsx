import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type LayoutRectangle,
} from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';

import { useEmbedWebView } from '@/hooks/useEmbedWebView';
import {
  FACEBOOK_SCRIPT,
  PLAYER_ORIGIN,
  playerArea,
  playerHtml,
  type EmbedPlayer,
} from '@/lib/embedPlayer';
import { withPluginWidth } from '@/lib/facebookVideo';
import { useStrings } from '@/lib/i18n';
import { useSetting } from '@/lib/settings';
import type { EmbedProvider } from '@/models/types';

import { EmbedFailure } from './EmbedFailure';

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
  const [failed, setFailed] = useState(false);
  const [box, setBox] = useState<LayoutRectangle | null>(null);
  const [facebookSource, setFacebookSource] = useState<PlayerSource | null>(null);
  const facebookDirectPlay = useSetting('facebookDirectPlay');
  // Kept from the start: a later change of the setting must not restart a playing video.
  const [direct] = useState(facebookDirectPlay);

  // Runs on unmount too, which covers a row scrolled out of the list.
  useFocusEffect(useCallback(() => onStop, [onStop]));

  // Android WebView keeps playing sound after the app is left.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') onStop();
    });
    return () => subscription.remove();
  }, [onStop]);

  const { webViewRef, webViewProps, fail } = useEmbedWebView({
    pluginUrl: facebookSource && 'uri' in facebookSource ? facebookSource.uri : undefined,
    onEscape: onStop,
    onFail: () => setFailed(true),
  });

  if (failed) {
    return <EmbedFailure message={strings.body.videoFailed} url={url} style={styles.failed} />;
  }

  if (provider !== 'facebook') {
    return (
      <WebView
        {...webViewProps}
        ref={webViewRef}
        mediaPlaybackRequiresUserAction={false}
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
          ref={webViewRef}
          mediaPlaybackRequiresUserAction={false}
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
  failed: { flex: 1 },
});
