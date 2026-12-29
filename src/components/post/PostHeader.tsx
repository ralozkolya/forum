import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Text, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, shareUrl } from '@/lib/navigation';
import type { Post, PostAuthor } from '@/models/types';

import { OverflowMenu } from '../OverflowMenu';
import { cardStyles } from './cardStyles';

const AVATAR_SIZE = 40;

function PostAvatar({ url }: { url: string | null }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <Avatar.Icon icon="account" size={AVATAR_SIZE} />;
  return (
    <Image
      source={{ uri: url }}
      contentFit="cover"
      style={[styles.avatar, { backgroundColor: colors.surfaceVariant }]}
      onError={() => setFailed(true)}
    />
  );
}

const DATE_HIT_SLOP = { top: 12, bottom: 12, left: 8, right: 16 };

function PostDate({ date }: { date: number }) {
  const format = useDateFormat();
  const { colors } = useTheme();
  const [absolute, setAbsolute] = useState(false);
  const exact = formatDateTime(date, format);
  return (
    // A screen reader always gets the exact time, so the toggle is not offered to it.
    <Pressable
      accessible={false}
      hitSlop={DATE_HIT_SLOP}
      disabled={!format.relativeTimes}
      onPress={() => setAbsolute(!absolute)}
    >
      <Text
        variant="labelSmall"
        style={{ color: colors.onSurfaceVariant }}
        accessibilityLabel={exact}
      >
        {absolute || !format.relativeTimes ? exact : formatRelativeTime(date, format)}
      </Text>
    </Pressable>
  );
}

function authorCaption({ title, group }: PostAuthor): string {
  return [...new Set([title, group].filter(Boolean))].join(' · ');
}

export const PostHeader = memo(function PostHeader({ post, url }: { post: Post; url: string }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { author, date, number } = post;
  const caption = authorCaption(author);
  const secondary = { color: colors.onSurfaceVariant };
  return (
    <View style={[cardStyles.top, styles.header, { backgroundColor: colors.elevation.level1 }]}>
      <PostAvatar url={author.avatarUrl} />
      <View style={styles.names}>
        <Text variant="titleSmall" numberOfLines={1}>
          {author.name}
        </Text>
        {caption ? (
          <Text variant="labelSmall" numberOfLines={1} style={secondary}>
            {caption}
          </Text>
        ) : null}
        <View style={styles.meta}>
          <Text variant="labelSmall" style={secondary}>
            {strings.topic.postNumber(number)}
          </Text>
          {date !== null ? <PostDate date={date} /> : null}
        </View>
      </View>
      <OverflowMenu
        size={20}
        accessibilityLabel={strings.topic.postActions(number)}
        actions={[
          {
            title: strings.openInBrowser,
            icon: 'open-in-new',
            onPress: () => void openInBrowser(url),
          },
          { title: strings.share, icon: 'share-variant', onPress: () => void shareUrl(url) },
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12 },
  avatar: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2 },
  names: { flex: 1, paddingVertical: 10 },
  meta: { flexDirection: 'row', gap: 8 },
});
