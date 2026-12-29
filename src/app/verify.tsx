import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Appbar, Button, ProgressBar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { browserSession } from '@/api/session';
import { useStrings } from '@/lib/i18n';
import { retryFailedQueries } from '@/lib/queryClient';
import { snackbarMessage } from '@/lib/store';
import { canVisit, classifyPage, PAGE_REPORT_SCRIPT, verificationUrl } from '@/lib/verification';

// WebView opens anything outside the whitelist in an external app, so everything has to reach
// onShouldStartLoadWithRequest, which cancels it instead.
const ORIGIN_WHITELIST = ['*'];

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function VerifyScreen() {
  const strings = useStrings();
  const params = useLocalSearchParams<{ url?: string }>();
  const [uri] = useState(() => verificationUrl(params.url));
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const finished = useRef(false);
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const onMessage = ({ nativeEvent }: WebViewMessageEvent) => {
    if (finished.current) return;
    const page = classifyPage(nativeEvent.data, nativeEvent.url);
    if (page.kind !== 'forum') return;
    finished.current = true;
    void browserSession.set(page.userAgent);
    close();
    snackbarMessage.set(strings.verify.done);
    void retryFailedQueries(queryClient);
  };

  const retry = () => {
    setLoading(true);
    setFailed(false);
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Appbar.Header style={{ backgroundColor: colors.elevation.level2 }}>
        <Appbar.Action icon="close" accessibilityLabel={strings.close} onPress={close} />
        <Appbar.Content title={strings.verify.title} />
      </Appbar.Header>
      {failed ? (
        <View style={styles.failed}>
          <Text variant="bodyLarge" style={styles.centered}>
            {strings.verify.loadFailed}
          </Text>
          <Button mode="contained" onPress={retry}>
            {strings.retry}
          </Button>
        </View>
      ) : (
        <>
          <Text variant="bodyMedium" style={styles.hint}>
            {strings.verify.hint}
          </Text>
          <View style={styles.progress}>
            {loading ? <ProgressBar indeterminate accessibilityLabel={strings.loading} /> : null}
          </View>
          <WebView
            testID="verify-webview"
            style={styles.fill}
            containerStyle={{ marginBottom: insets.bottom }}
            source={{ uri }}
            originWhitelist={ORIGIN_WHITELIST}
            onShouldStartLoadWithRequest={({ url, isTopFrame }) => !isTopFrame || canVisit(url)}
            injectedJavaScript={PAGE_REPORT_SCRIPT}
            onMessage={onMessage}
            onLoadStart={({ nativeEvent }) => {
              setLoading(true);
              // Android lets a navigation through when JS takes over 250 ms to answer.
              if (/^https?:/i.test(nativeEvent.url) && !canVisit(nativeEvent.url)) setFailed(true);
            }}
            onLoadEnd={() => setLoading(false)}
            onError={() => setFailed(true)}
            onRenderProcessGone={() => setFailed(true)}
            setSupportMultipleWindows={false}
            allowFileAccess={false}
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hint: { paddingHorizontal: 16, paddingVertical: 12 },
  progress: { height: 4 },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  centered: { textAlign: 'center' },
});
