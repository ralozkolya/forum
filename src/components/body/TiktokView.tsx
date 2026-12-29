import { useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { FIXED_PAGE_PROPS, useEmbedWebView } from '@/hooks/useEmbedWebView';
import { useScreenActive } from '@/hooks/useScreenActive';
import type { EmbedCard } from '@/lib/embedCards';
import { PLAYER_ORIGIN } from '@/lib/embedPlayer';
import { useStrings } from '@/lib/i18n';
import { activePlayerId } from '@/lib/store';
import {
  forgetAutoplay,
  parseTiktokMessage,
  PAUSE_TIKTOK_SCRIPT,
  startsByItself,
  TIKTOK_RATIO,
  tiktokHtml,
} from '@/lib/tiktok';

import { EmbedFailure } from './EmbedFailure';
import { EmbedLoading } from './EmbedLoading';

interface Props {
  card: EmbedCard;
  url: string;
  cornerRadius: number;
}

export function TiktokView({ card, url, cornerRadius }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  const active = useScreenActive();
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);

  return (
    <View
      testID="tiktok-box"
      style={[
        styles.box,
        {
          borderBottomLeftRadius: cornerRadius,
          borderBottomRightRadius: cornerRadius,
          backgroundColor: colors.surfaceVariant,
        },
      ]}
    >
      {failed ? (
        <EmbedFailure message={strings.body.videoFailed} url={url} style={styles.fill} />
      ) : active ? (
        <TiktokFrame
          key={reloads}
          card={card}
          onEscape={() => setReloads(reloads + 1)}
          onFail={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
}

function release(playerId: string) {
  if (activePlayerId.get() === playerId) activePlayerId.set(null);
}

interface TiktokFrameProps {
  card: EmbedCard;
  onEscape: () => void;
  onFail: () => void;
}

function TiktokFrame({ card, onEscape, onFail }: TiktokFrameProps) {
  const playerId = useId();
  const [loaded, setLoaded] = useState(false);
  // Kept from the start: a new page would restart the video.
  const [source] = useState(() => ({
    html: tiktokHtml(card.id, startsByItself(card)),
    baseUrl: `${PLAYER_ORIGIN}/`,
  }));
  useEffect(() => forgetAutoplay(card), [card]);

  const { webViewRef, webViewProps } = useEmbedWebView({
    onEscape,
    onFail,
    onMessage: (data) => {
      const message = parseTiktokMessage(data);
      if (message === 'playing') activePlayerId.set(playerId);
      else if (message === 'stopped') release(playerId);
      else if (message === 'failed') onFail();
    },
  });

  // Another player that starts pauses this one, which keeps its place in the video.
  useEffect(() => {
    let playing = false;
    const unsubscribe = activePlayerId.subscribe(() => {
      const current = activePlayerId.get();
      if (playing && current !== null && current !== playerId) {
        webViewRef.current?.injectJavaScript(PAUSE_TIKTOK_SCRIPT);
      }
      playing = current === playerId;
    });
    return () => {
      unsubscribe();
      release(playerId);
    };
  }, [playerId, webViewRef]);

  return (
    <>
      <WebView
        {...webViewProps}
        {...FIXED_PAGE_PROPS}
        ref={webViewRef}
        testID="tiktok-frame"
        style={styles.frame}
        source={source}
        // Not incognito, which on Android clears the cookies of the whole app.
        thirdPartyCookiesEnabled={false}
        mediaPlaybackRequiresUserAction={false}
        onLoadEnd={() => setLoaded(true)}
      />
      {loaded ? null : <EmbedLoading />}
    </>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', aspectRatio: TIKTOK_RATIO, overflow: 'hidden' },
  fill: { flex: 1 },
  frame: { flex: 1, backgroundColor: 'transparent' },
});
