import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatListTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openMessage } from '@/lib/navigation';
import type { MessageSummary } from '@/models/types';

export const MessageRow = memo(function MessageRow({ message }: { message: MessageSummary }) {
  const strings = useStrings();
  const format = useDateFormat();
  const { colors } = useTheme();
  const { subject, member, date, unread, url } = message;
  const byline = [member.name, date !== null && formatListTime(date, format)];
  return (
    <TouchableRipple
      accessibilityRole="button"
      style={{ backgroundColor: colors.surface }}
      onPress={() => openMessage(url)}
    >
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text variant="titleSmall" numberOfLines={2} style={unread && styles.unread}>
            {subject}
          </Text>
          <Text
            variant="labelSmall"
            numberOfLines={1}
            style={{ color: colors.onSurfaceVariant }}
          >
            {byline.filter(Boolean).join(' · ')}
          </Text>
        </View>
        {unread ? (
          <View accessible accessibilityLabel={strings.messages.unread}>
            <Icon source="circle" size={10} color={colors.primary} />
          </View>
        ) : null}
      </View>
    </TouchableRipple>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  texts: { flex: 1, gap: 3 },
  unread: { fontWeight: 'bold' },
});
