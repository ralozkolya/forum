import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Icon, Text, useTheme } from 'react-native-paper';

import { isAllowedUrl, openInBrowser, openVerification } from '@/lib/navigation';
import { strings } from '@/lib/strings';
import { ForumError } from '@/models/types';

export function LoadingState() {
  return (
    <View style={styles.fill}>
      <ActivityIndicator size="large" accessibilityLabel={strings.loading} />
    </View>
  );
}

export function EmptyState({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.fill}>
      <Icon source="tray" size={48} color={colors.onSurfaceVariant} />
      <Text variant="bodyLarge" style={styles.centered}>
        {message}
      </Text>
    </View>
  );
}

function errorMessage(error: unknown): string {
  if (!(error instanceof ForumError)) return strings.unknownError;
  return error.afterVerification ? strings.stillBlocked : strings.errors[error.kind];
}

const isBlocked = (error: unknown): error is ForumError =>
  error instanceof ForumError && error.kind === 'blocked';

interface Action {
  label: string;
  onPress: () => void;
}

// Most useful first.
function errorActions(error: unknown, onRetry: () => void, url: string | null): Action[] {
  const retry = { label: strings.retry, onPress: onRetry };
  const browser =
    url && isAllowedUrl(url)
      ? [{ label: strings.openInBrowser, onPress: () => void openInBrowser(url) }]
      : [];
  if (!isBlocked(error)) return [retry, ...browser];

  const verify = () => openVerification(error.url ?? url);
  return error.afterVerification
    ? [...browser, { label: strings.verify.again, onPress: verify }]
    : [{ label: strings.verify.action, onPress: verify }, ...browser, retry];
}

interface ErrorStateProps {
  error: unknown;
  onRetry: () => void;
  url?: string;
}

export function ErrorState({ error, onRetry, url }: ErrorStateProps) {
  const { colors } = useTheme();
  const target = url ?? (error instanceof ForumError ? error.url : null);
  const siteText =
    error instanceof ForumError && error.kind === 'site_message' ? error.message : null;
  return (
    <View style={styles.fill}>
      <Icon source="alert-circle-outline" size={48} color={colors.error} />
      <Text variant="bodyLarge" style={styles.centered}>
        {errorMessage(error)}
      </Text>
      {siteText ? (
        <Text variant="bodyMedium" style={[styles.centered, { color: colors.onSurfaceVariant }]}>
          {siteText}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {errorActions(error, onRetry, target).map(({ label, onPress }, index) => (
          <Button key={label} mode={index === 0 ? 'contained' : 'outlined'} onPress={onPress}>
            {label}
          </Button>
        ))}
      </View>
    </View>
  );
}

interface InlineErrorProps {
  message: string;
  error: unknown;
  onRetry: () => void;
}

export function InlineError({ message, error, onRetry }: InlineErrorProps) {
  const { colors } = useTheme();
  const actions = errorActions(error, onRetry, error instanceof ForumError ? error.url : null);
  const shown = isBlocked(error) && error.afterVerification ? actions : actions.slice(0, 1);
  return (
    <View style={[styles.inline, { backgroundColor: colors.errorContainer }]}>
      <Text variant="bodyMedium" style={[styles.inlineText, { color: colors.onErrorContainer }]}>
        {isBlocked(error) ? errorMessage(error) : message}
      </Text>
      {shown.map(({ label, onPress }) => (
        <Button key={label} compact textColor={colors.onErrorContainer} onPress={onPress}>
          {label}
        </Button>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  centered: { textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  inline: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  inlineText: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
});
