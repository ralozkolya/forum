import { memo } from 'react';
import { StyleSheet } from 'react-native';
import { Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatListTime } from '@/lib/format';
import { openTopic } from '@/lib/navigation';
import type { SearchPost } from '@/models/types';

export const SearchPostRow = memo(function SearchPostRow({ post }: { post: SearchPost }) {
  const format = useDateFormat();
  const { colors } = useTheme();
  const { id, topicId, topicTitle, forum, author, date, excerpt } = post;
  const secondary = { color: colors.onSurfaceVariant };
  const byline = [author?.name, date !== null && formatListTime(date, format), forum?.name];
  return (
    <TouchableRipple
      accessibilityRole="button"
      style={[styles.row, { backgroundColor: colors.surface }]}
      onPress={() => openTopic(topicId, { title: topicTitle, postId: id })}
    >
      <>
        <Text variant="titleSmall" numberOfLines={2}>
          {topicTitle}
        </Text>
        {excerpt ? (
          <Text variant="bodyMedium" numberOfLines={4}>
            {excerpt}
          </Text>
        ) : null}
        <Text variant="labelSmall" numberOfLines={1} style={secondary}>
          {byline.filter(Boolean).join(' · ')}
        </Text>
      </>
    </TouchableRipple>
  );
});

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 10, gap: 3 },
});
