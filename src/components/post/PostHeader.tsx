import { memo, use, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { memberSession } from '@/api/memberSession';
import { useDateFormat } from '@/hooks/useDateFormat';
import { IgnoringContext } from '@/hooks/useIgnoring';
import { useMessageLink } from '@/hooks/useMessageLink';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { memberCaption } from '@/lib/memberCaption';
import {
  openCompose,
  openInBrowser,
  openMessageForm,
  openProfile,
  openReport,
  shareUrl,
} from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { Post } from '@/models/types';

import { MemberAvatar } from '../MemberAvatar';
import { OverflowMenu, type MenuAction } from '../OverflowMenu';
import { usePostingLink } from '../posting/PostingFab';
import { cardStyles } from './cardStyles';
import { IgnoreDialog } from './IgnoreDialog';

const AVATAR_SIZE = 40;

const DATE_HIT_SLOP = { top: 12, bottom: 12, left: 8, right: 16 };

export function PostDate({ date }: { date: number }) {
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

function PostMenu({ post, url }: { post: Post; url: string }) {
  const strings = useStrings();
  const member = useStore(memberSession.store);
  const ignoring = use(IgnoringContext);
  const [confirming, setConfirming] = useState(false);
  const { ignored, ignoreUrl, number, reportUrl } = post;
  const editLink = usePostingLink(post.editUrl);
  const quoteLink = usePostingLink(post.quoteUrl);
  const { id, name } = post.author;
  const messageLink = useMessageLink(post.messageUrl, post.author);
  const isOwn = member !== null && (member.id === null ? name === member.name : id === member.id);

  const setIgnored = (next: boolean) => {
    if (id !== null && ignoreUrl) {
      ignoring?.change({ member: { id, name }, link: ignoreUrl, ignored: next });
    }
  };

  const actions: MenuAction[] = [];
  if (editLink) {
    actions.push({
      title: strings.posting.edit,
      icon: 'pencil',
      onPress: () => openCompose(editLink),
    });
  }
  if (quoteLink) {
    actions.push({
      title: strings.posting.quote,
      icon: 'format-quote-close',
      onPress: () => openCompose(quoteLink),
    });
  }
  if (id) {
    actions.push({
      title: strings.profile.title,
      icon: 'account',
      onPress: () => openProfile(id, name),
    });
  }
  if (messageLink) {
    actions.push({
      title: strings.messages.sendMessage,
      icon: 'email',
      onPress: () => openMessageForm(messageLink),
    });
  }
  if (member && ignoring && id && ignoreUrl && !isOwn) {
    actions.push(
      ignored
        ? {
            title: strings.moderation.stopIgnoring,
            icon: 'account-check',
            onPress: () => setIgnored(false),
          }
        : {
            title: strings.moderation.ignore,
            icon: 'account-cancel',
            onPress: () => setConfirming(true),
          },
    );
  }
  if (member && reportUrl) {
    actions.push({
      title: strings.moderation.report,
      icon: 'flag',
      onPress: () => openReport(post),
    });
  }
  actions.push(
    {
      title: strings.openInBrowser,
      icon: 'open-in-new',
      onPress: () => void openInBrowser(url),
    },
    { title: strings.share, icon: 'share-variant', onPress: () => void shareUrl(url) },
  );

  return (
    <>
      <OverflowMenu
        size={20}
        accessibilityLabel={strings.topic.postActions(number)}
        actions={actions}
      />
      {confirming ? (
        <IgnoreDialog
          name={name}
          onDismiss={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            setIgnored(true);
          }}
        />
      ) : null}
    </>
  );
}

export const PostHeader = memo(function PostHeader({ post, url }: { post: Post; url: string }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { author, date, number } = post;
  const caption = memberCaption(author);
  const secondary = { color: colors.onSurfaceVariant };
  return (
    <View style={[cardStyles.top, styles.header, { backgroundColor: colors.elevation.level1 }]}>
      <MemberAvatar url={author.avatarUrl} size={AVATAR_SIZE} />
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
      <PostMenu post={post} url={url} />
    </View>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 12 },
  names: { flex: 1, paddingVertical: 10 },
  meta: { flexDirection: 'row', gap: 8 },
});
