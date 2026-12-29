import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';
import { openSignIn } from '@/lib/navigation';
import { noticeText } from '@/lib/searchText';
import type { SearchNotice } from '@/models/types';

const ICONS: Record<SearchNotice['kind'], string> = {
  nothingFound: 'magnify-close',
  flood: 'timer-sand',
  badWords: 'alert-circle-outline',
  signInNeeded: 'account-lock',
  message: 'alert-circle-outline',
};

interface Props {
  notice: SearchNotice;
  /** Asks the forum again. Only offered where that can help. */
  onRetry?: () => void;
}

export function SearchMessage({ notice, onRetry }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      <Icon source={ICONS[notice.kind]} size={48} color={colors.onSurfaceVariant} />
      <Text variant="bodyLarge" accessibilityLiveRegion="polite" style={styles.text}>
        {noticeText(notice, strings)}
      </Text>
      {notice.kind === 'signInNeeded' ? (
        <Button mode="contained" onPress={openSignIn}>
          {strings.auth.signIn}
        </Button>
      ) : null}
      {onRetry && (notice.kind === 'signInNeeded' || notice.kind === 'flood') ? (
        <Button mode="outlined" onPress={onRetry}>
          {strings.retry}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  message: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  text: { textAlign: 'center' },
});
