import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatCompactNumber, formatListTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openForum, openForumSummary, openTopic } from '@/lib/navigation';
import type { Strings } from '@/lib/strings';
import type { ForumLastPost, ForumSummary } from '@/models/types';

function countsLine({ topicCount, postCount }: ForumSummary, strings: Strings): string {
  return [
    topicCount !== null && strings.home.topics(formatCompactNumber(topicCount), topicCount),
    postCount !== null && strings.home.posts(formatCompactNumber(postCount), postCount),
  ]
    .filter(Boolean)
    .join(' · ');
}

function LastPostLine({ lastPost }: { lastPost: ForumLastPost }) {
  const strings = useStrings();
  const format = useDateFormat();
  const { colors } = useTheme();
  const { topicId, topicTitle, author, date } = lastPost;
  const meta = [date !== null && formatListTime(date, format), author?.name]
    .filter(Boolean)
    .join(' · ');
  return (
    <TouchableRipple
      accessibilityRole="button"
      accessibilityLabel={strings.home.openLastTopic(topicTitle ?? '')}
      onPress={() => openTopic(topicId, { title: topicTitle })}
      style={styles.lastPost}
    >
      <View style={styles.lastPostContent}>
        <Icon source="message-text-outline" size={16} color={colors.onSurfaceVariant} />
        <View style={styles.flex}>
          {topicTitle ? (
            <Text variant="bodySmall" numberOfLines={1} style={{ color: colors.primary }}>
              {topicTitle}
            </Text>
          ) : null}
          {meta ? (
            <Text
              variant="labelSmall"
              numberOfLines={1}
              style={{ color: colors.onSurfaceVariant }}
            >
              {meta}
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableRipple>
  );
}

interface Props {
  forum: ForumSummary;
  compact?: boolean;
}

export const ForumRow = memo(function ForumRow({ forum, compact = false }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  const counts = countsLine(forum, strings);
  const secondary = { color: colors.onSurfaceVariant };
  return (
    <View style={{ backgroundColor: colors.surface }}>
      <TouchableRipple accessibilityRole="button" onPress={() => openForumSummary(forum)}>
        <View style={compact ? styles.compactMain : styles.main}>
          <View style={styles.titleLine}>
            <Text variant={compact ? 'bodyLarge' : 'titleMedium'} style={styles.flex}>
              {forum.name}
            </Text>
            {forum.redirect ? (
              <Icon source="arrow-top-right" size={18} color={colors.onSurfaceVariant} />
            ) : null}
          </View>
          {forum.description && !compact ? (
            <Text variant="bodySmall" style={secondary}>
              {forum.description}
            </Text>
          ) : null}
          {counts ? (
            <Text variant="labelSmall" style={secondary}>
              {counts}
            </Text>
          ) : null}
        </View>
      </TouchableRipple>
      {forum.subforums.length > 0 && !compact ? (
        <View style={styles.chips}>
          {forum.subforums.map(({ id, name }) => (
            <Chip key={id} compact mode="outlined" onPress={() => openForum(id, name)}>
              {name}
            </Chip>
          ))}
        </View>
      ) : null}
      {forum.lastPost && !compact ? <LastPostLine lastPost={forum.lastPost} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  main: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  compactMain: { paddingHorizontal: 16, paddingVertical: 10, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  lastPost: { paddingHorizontal: 16, paddingVertical: 8 },
  lastPostContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
