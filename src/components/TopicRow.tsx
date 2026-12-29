import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatCompactNumber, formatListTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openTopic } from '@/lib/navigation';
import type { Strings } from '@/lib/strings';
import type { TopicSummary } from '@/models/types';

function statusIcons(topic: TopicSummary, strings: Strings) {
  const { status } = strings.forum;
  return [
    { shown: topic.pinned, icon: 'pin', label: status.pinned },
    { shown: topic.locked, icon: 'lock', label: status.locked },
    { shown: topic.poll, icon: 'poll', label: status.poll },
    { shown: topic.movedToForumId !== null, icon: 'arrow-right-bold', label: status.moved },
  ].filter(({ shown }) => shown);
}

interface Props {
  topic: TopicSummary;
  /** Where the topic is, in lists of more than one forum. */
  forumName?: string;
}

export const TopicRow = memo(function TopicRow({ topic, forumName }: Props) {
  const strings = useStrings();
  const format = useDateFormat();
  const { colors } = useTheme();
  const { id, title, description, starter, replyCount, viewCount, pageCount } = topic;
  const secondary = { color: colors.onSurfaceVariant };
  const lastPost = [
    topic.lastPostAt !== null && formatListTime(topic.lastPostAt, format),
    topic.lastPoster?.name,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.row, { backgroundColor: colors.surface }]}>
      <TouchableRipple
        accessibilityRole="button"
        style={styles.flex}
        onPress={() => openTopic(id, { title })}
      >
        <View style={styles.main}>
          <Text variant="titleSmall" numberOfLines={2}>
            {title}
          </Text>
          {description ? (
            <Text variant="bodySmall" numberOfLines={1} style={secondary}>
              {description}
            </Text>
          ) : null}
          <View style={styles.meta}>
            {statusIcons(topic, strings).map(({ icon, label }) => (
              <View key={icon} accessible accessibilityLabel={label}>
                <Icon source={icon} size={14} color={colors.primary} />
              </View>
            ))}
            {starter ? (
              <Text variant="labelSmall" numberOfLines={1} style={[styles.shrink, secondary]}>
                {strings.forum.startedBy(starter.name)}
              </Text>
            ) : null}
            {replyCount !== null ? (
              <Count
                icon="comment-outline"
                value={replyCount}
                label={strings.forum.replies(String(replyCount))}
              />
            ) : null}
            {viewCount !== null ? (
              <Count
                icon="eye-outline"
                value={viewCount}
                label={strings.forum.views(String(viewCount))}
              />
            ) : null}
          </View>
          {forumName ? (
            <Text variant="labelSmall" numberOfLines={1} style={{ color: colors.primary }}>
              {forumName}
            </Text>
          ) : null}
          {lastPost ? (
            <Text variant="labelSmall" numberOfLines={1} style={secondary}>
              {lastPost}
            </Text>
          ) : null}
        </View>
      </TouchableRipple>
      {pageCount > 1 ? (
        <IconButton
          icon="page-last"
          accessibilityLabel={strings.forum.lastPage(pageCount)}
          onPress={() => openTopic(id, { title, offset: topic.lastPageOffset })}
        />
      ) : null}
    </View>
  );
});

function Count({ icon, value, label }: { icon: string; value: number; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.count} accessible accessibilityLabel={label}>
      <Icon source={icon} size={14} color={colors.onSurfaceVariant} />
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {formatCompactNumber(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  main: { paddingHorizontal: 16, paddingVertical: 10, gap: 3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
