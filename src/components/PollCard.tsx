import { StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from 'react-native-paper';

import { formatCompactNumber } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import type { Poll } from '@/models/types';

export function PollCard({ poll }: { poll: Poll }) {
  const strings = useStrings();
  const { colors, roundness } = useTheme();
  const total = poll.totalVotes ?? poll.options.reduce((sum, { votes }) => sum + votes, 0);
  return (
    <Card mode="outlined" style={styles.card}>
      <Card.Content style={styles.content}>
        <Text variant="titleMedium">{poll.question}</Text>
        {poll.options.map(({ text, votes, percent }, index) => {
          const share = Math.min(100, Math.max(0, percent ?? (total ? (votes / total) * 100 : 0)));
          return (
            <View key={index} style={styles.option}>
              <View style={styles.optionText}>
                <Text variant="bodyMedium" style={styles.flex}>
                  {text}
                </Text>
                <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
                  {`${strings.topic.votes(formatCompactNumber(votes), votes)} · ${Math.round(share)}%`}
                </Text>
              </View>
              <View
                style={[
                  styles.track,
                  { backgroundColor: colors.surfaceVariant, borderRadius: roundness },
                ]}
              >
                <View
                  testID={`poll-bar-${index}`}
                  style={{ width: `${share}%`, height: 8, backgroundColor: colors.primary }}
                />
              </View>
            </View>
          );
        })}
        <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
          {strings.topic.totalVotes(formatCompactNumber(total))}
        </Text>
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { marginHorizontal: 8, marginTop: 8 },
  content: { gap: 12 },
  option: { gap: 4 },
  optionText: { flexDirection: 'row', gap: 12, alignItems: 'flex-end' },
  track: { height: 8, overflow: 'hidden' },
});
