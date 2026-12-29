import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Divider, Icon, Text, useTheme } from 'react-native-paper';

import { memberSession } from '@/api/memberSession';
import { useStrings } from '@/lib/i18n';
import { isAllowedUrl, openInBrowser, openVerification } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import { ForumError } from '@/models/types';

export function LoadingState() {
  const strings = useStrings();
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

function errorMessage(error: unknown, strings: Strings): string {
  if (!(error instanceof ForumError)) return strings.unknownError;
  return error.afterVerification ? strings.stillBlocked : strings.errors[error.kind];
}

const isBlocked = (error: unknown): error is ForumError =>
  error instanceof ForumError && error.kind === 'blocked';

interface Action {
  label: string;
  onPress: () => void;
}

interface ErrorActions {
  // Most useful first.
  inApp: Action[];
  browser: Action | null;
}

function errorActions(
  error: unknown,
  onRetry: () => void,
  url: string | null,
  strings: Strings,
): ErrorActions {
  const retry = { label: strings.retry, onPress: onRetry };
  const browser =
    url && isAllowedUrl(url)
      ? { label: strings.openInBrowser, onPress: () => void openInBrowser(url) }
      : null;
  if (!isBlocked(error)) return { inApp: [retry], browser };

  const verify = () => openVerification(error.url ?? url);
  return error.afterVerification
    ? { inApp: [{ label: strings.verify.again, onPress: verify }], browser }
    : { inApp: [{ label: strings.verify.action, onPress: verify }, retry], browser };
}

interface ErrorStateProps {
  error: unknown;
  onRetry: () => void;
  url?: string;
  notFoundMessage?: string;
}

export function ErrorState({ error, onRetry, url, notFoundMessage }: ErrorStateProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const target = url ?? (error instanceof ForumError ? error.url : null);
  const isMember = useStore(memberSession.store) !== null;
  const isNotFound = error instanceof ForumError && error.kind === 'not_found';
  const isForbidden = error instanceof ForumError && error.kind === 'no_permission';
  const siteText =
    error instanceof ForumError && error.kind === 'site_message' ? error.message : null;
  const { inApp, browser } = errorActions(error, onRetry, target, strings);
  // Once the check has been passed in vain, the browser is the only way left to read the page.
  const browserIsMain = browser !== null && isBlocked(error) && error.afterVerification;
  return (
    <View style={styles.fill}>
      <Icon source="alert-circle-outline" size={48} color={colors.error} />
      <Text variant="bodyLarge" style={styles.centered}>
        {(isNotFound && notFoundMessage) ||
          (isForbidden && isMember && strings.noPermissionForMember) ||
          errorMessage(error, strings)}
      </Text>
      {siteText ? (
        <Text variant="bodyMedium" style={[styles.centered, { color: colors.onSurfaceVariant }]}>
          {siteText}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {inApp.map(({ label, onPress }, index) => (
          <Button
            key={label}
            mode={index === 0 && !browserIsMain ? 'contained' : 'outlined'}
            onPress={onPress}
          >
            {label}
          </Button>
        ))}
      </View>
      {browser ? (
        <>
          <Divider style={styles.divider} />
          <Button
            mode={browserIsMain ? 'contained' : 'text'}
            icon="open-in-new"
            onPress={browser.onPress}
          >
            {browser.label}
          </Button>
          {isBlocked(error) && !error.afterVerification ? (
            <Text variant="bodySmall" style={[styles.centered, { color: colors.onSurfaceVariant }]}>
              {strings.verify.browserNote}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

interface InlineErrorProps {
  message: string;
  error: unknown;
  onRetry: () => void;
}

export function InlineError({ message, error, onRetry }: InlineErrorProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { inApp, browser } = errorActions(
    error,
    onRetry,
    error instanceof ForumError ? error.url : null,
    strings,
  );
  const shown =
    isBlocked(error) && error.afterVerification
      ? [...(browser ? [browser] : []), ...inApp]
      : inApp.slice(0, 1);
  return (
    <View style={[styles.inline, { backgroundColor: colors.errorContainer }]}>
      <Text variant="bodyMedium" style={[styles.inlineText, { color: colors.onErrorContainer }]}>
        {isBlocked(error) ? errorMessage(error, strings) : message}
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
  divider: { alignSelf: 'stretch' },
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
