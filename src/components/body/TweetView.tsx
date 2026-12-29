import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, useTheme } from 'react-native-paper';
import { WebView } from 'react-native-webview';

import { useEmbedWebView } from '@/hooks/useEmbedWebView';
import { useScreenActive } from '@/hooks/useScreenActive';
import { PLAYER_ORIGIN } from '@/lib/embedPlayer';
import { useStrings } from '@/lib/i18n';
import { useSetting } from '@/lib/settings';
import { parseTweetMessage, TWEET_LANGUAGES, tweetHtml, type TweetMessage } from '@/lib/tweet';
import {
  isTweetMissing,
  rememberTweetHeight,
  rememberTweetMissing,
  tweetHeight,
  type TweetCard,
} from '@/lib/tweetCards';

import { EmbedFailure } from './EmbedFailure';

// Between a tweet of a few lines (about 300) and one with a picture (about 500).
export const RESERVED_TWEET_HEIGHT = 400;

export function TweetView({ card, url }: { card: TweetCard; url: string }) {
  const strings = useStrings();
  const theme = useTheme().dark ? 'dark' : 'light';
  const language = TWEET_LANGUAGES[useSetting('language')];
  // A tweet can hold a playing video, so nothing of it stays loaded out of sight.
  const active = useScreenActive();
  const [height, setHeight] = useState(() => tweetHeight(card) ?? RESERVED_TWEET_HEIGHT);
  const [failed, setFailed] = useState(() => isTweetMissing(card));
  const [reloads, setReloads] = useState(0);

  if (failed) return <EmbedFailure message={strings.body.tweetFailed} url={url} />;

  const onMessage = (message: TweetMessage) => {
    if (message.type === 'height') {
      rememberTweetHeight(card, message.height);
      setHeight(message.height);
      return;
    }
    if (message.type === 'missing') rememberTweetMissing(card);
    setFailed(true);
  };

  return (
    <View testID="tweet-box" style={{ height }}>
      {active ? (
        <TweetFrame
          key={`${theme}-${language}-${reloads}`}
          html={tweetHtml(card.tweetId, { theme, language })}
          onMessage={onMessage}
          onEscape={() => setReloads(reloads + 1)}
          onFail={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
}

interface TweetFrameProps {
  html: string;
  onMessage: (message: TweetMessage) => void;
  onEscape: () => void;
  onFail: () => void;
}

function TweetFrame({ html, onMessage, onEscape, onFail }: TweetFrameProps) {
  const strings = useStrings();
  const [loaded, setLoaded] = useState(false);
  const { webViewRef, webViewProps } = useEmbedWebView({
    onEscape,
    onFail,
    onMessage: (data) => {
      const message = parseTweetMessage(data);
      if (!message) return;
      if (message.type === 'height') setLoaded(true);
      onMessage(message);
    },
  });
  return (
    <>
      <WebView
        {...webViewProps}
        ref={webViewRef}
        testID="tweet-frame"
        style={styles.frame}
        source={{ html, baseUrl: `${PLAYER_ORIGIN}/` }}
        // Not incognito, which on Android clears the cookies of the whole app.
        thirdPartyCookiesEnabled={false}
        mediaPlaybackRequiresUserAction
        // The list scrolls, never the tweet; a page zoomed in by a pinch would scroll by itself.
        scrollEnabled={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
      />
      {loaded ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading]}>
          <ActivityIndicator accessibilityLabel={strings.loading} />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: 'transparent' },
  loading: { alignItems: 'center', justifyContent: 'center' },
});
