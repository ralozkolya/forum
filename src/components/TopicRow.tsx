import { useQueryClient } from '@tanstack/react-query';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { memberSession } from '@/api/memberSession';
import { useDateFormat } from '@/hooks/useDateFormat';
import { formatCompactNumber, formatListTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openTopic } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Strings } from '@/lib/strings';
import type { TopicSummary } from '@/models/types';

import { FirstUnreadButton } from './FirstUnreadButton';

const BUTTON_WIDTH = 52;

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
  const isMember = useStore(memberSession.store) !== null;
  const queryClient = useQueryClient();
  const { id, title, description, starter, replyCount, viewCount, unread } = topic;
  const secondary = { color: colors.onSurfaceVariant };
  const lastPost = [
    topic.lastPostAt !== null && formatListTime(topic.lastPostAt, format),
    topic.lastPoster?.name,
  ]
    .filter(Boolean)
    .join(' · ');

  const open = (position?: { offset: number; postId?: number }) => {
    // Pages loaded before the new posts would hide them, and the forum would not learn of the visit.
    if (unread) {
      void queryClient.invalidateQueries({ queryKey: ['topic', id], refetchType: 'none' });
    }
    openTopic(id, { title, ...position });
  };

  return (
    <View style={{ backgroundColor: colors.surface }}>
      <TouchableRipple accessibilityRole="button" onPress={() => open()}>
        {/* A member's rows always leave room for the button, so that no text moves without it. */}
        <View style={[styles.main, isMember && styles.beforeButton]}>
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
      {isMember && unread ? (
        <View style={styles.unread}>
          <FirstUnreadButton topic={topic} onOpen={open} />
        </View>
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
  shrink: { flexShrink: 1 },
  // On top of the row, so that the row's ripple spans the full width.
  unread: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: BUTTON_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: { paddingHorizontal: 16, paddingVertical: 10, gap: 3 },
  beforeButton: { paddingRight: BUTTON_WIDTH },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 3 },
});
