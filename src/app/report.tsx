import { useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchReportForm } from '@/api';
import { memberSession } from '@/api/memberSession';
import { sendReport } from '@/api/moderation';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { getStrings, useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { snackbarMessage, useStore } from '@/lib/store';
import type { ReportForm } from '@/models/types';

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function ReportScreen() {
  const strings = useStrings();
  const { url = '', author, number } = useLocalSearchParams<{
    url: string;
    author?: string;
    number?: string;
  }>();
  const isMember = useStore(memberSession.store) !== null;
  const { data, error, refetch } = useQuery({
    queryKey: ['report-form', url],
    queryFn: ({ signal }) => fetchReportForm(url, signal),
    enabled: isMember,
    staleTime: Infinity,
  });
  const post = [author, number && strings.topic.postNumber(Number(number))];
  return (
    <>
      <Stack.Screen options={{ title: strings.moderation.reportTitle }} />
      {!isMember ? (
        <EmptyState message={strings.errors.no_permission} />
      ) : data ? (
        <ReportEditor link={url} form={data} post={post.filter(Boolean).join(' · ')} />
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

interface ReportEditorProps {
  link: string;
  form: ReportForm;
  /** Tells the user which post it is. */
  post: string;
}

function ReportEditor({ link, form, post }: ReportEditorProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<'failed' | 'stillBlocked' | null>(null);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const send = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setFailure(null);
    const result = await sendReport({ link, form, message });
    const { reportFailed, reportSent } = getStrings().moderation;
    if (result.kind === 'sent') {
      snackbarMessage.set(reportSent);
      if (mounted.current) close();
      return;
    }
    if (!mounted.current) {
      snackbarMessage.set(reportFailed);
      return;
    }
    busy.current = false;
    setSending(false);
    const stillBlocked = result.kind === 'blocked' && result.afterVerification;
    setFailure(stillBlocked ? 'stillBlocked' : 'failed');
    // After the check the user decides whether to send it again.
    if (result.kind === 'blocked' && !stillBlocked) openVerification(result.url);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: 16 + insets.bottom }]}
    >
      <Text variant="titleMedium">{post}</Text>
      <TextInput
        mode="outlined"
        testID="report-message"
        label={strings.moderation.reportMessage}
        value={message}
        onChangeText={setMessage}
        editable={!sending}
        multiline
        maxLength={form.maxLength ?? undefined}
        style={styles.message}
      />
      {failure ? (
        <Text variant="bodyMedium" accessibilityLiveRegion="polite" style={{ color: colors.error }}>
          {failure === 'stillBlocked' ? strings.stillBlocked : strings.moderation.reportFailed}
        </Text>
      ) : null}
      <Button
        mode="contained"
        disabled={sending || !message.trim()}
        loading={sending}
        onPress={() => void send()}
      >
        {strings.moderation.send}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  message: { minHeight: 160 },
});
