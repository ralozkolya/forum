import { useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProgressBar, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { messageTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import { deleteMessage } from '@/api/messages';
import { BlockPathContext } from '@/components/body/bodyContext';
import { PostBody } from '@/components/body/PostBody';
import { MemberAvatar } from '@/components/MemberAvatar';
import { DeleteDialog } from '@/components/messages/DeleteDialog';
import { OverflowMenu, type MenuAction } from '@/components/OverflowMenu';
import { cardStyles } from '@/components/post/cardStyles';
import { PostFooter } from '@/components/post/PostFooter';
import { PostDate } from '@/components/post/PostHeader';
import { HeaderAction } from '@/components/posting/HeaderAction';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { useMessage } from '@/hooks/useMessages';
import { getStrings, useStrings } from '@/lib/i18n';
import { listedMessage, removeFromLists } from '@/lib/messages';
import { openMessageForm, openProfile, openVerification } from '@/lib/navigation';
import { snackbarMessage, useStore } from '@/lib/store';
import type { Member, MessageFolder, PrivateMessage, UserRef } from '@/models/types';

const AVATAR_SIZE = 40;

export default function MessageScreen() {
  const strings = useStrings();
  const { link = '' } = useLocalSearchParams<{ link: string }>();
  const target = messageTarget(link);
  const member = useStore(memberSession.store);
  const { data, error, isFetching, refetch } = useMessage(link);

  if (member && data && target?.kind === 'read') {
    return <Message key={data.id} message={data} folder={target.folder} member={member} />;
  }
  return (
    <>
      <Stack.Screen options={{ title: strings.messages.title }} />
      {!member ? (
        <EmptyState message={strings.errors.no_permission} />
      ) : error && !isFetching ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

interface MessageProps {
  message: PrivateMessage;
  folder: MessageFolder;
  member: Member;
}

function Message({ message, folder, member }: MessageProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [listed] = useState(() => listedMessage(queryClient, message.id));
  const [confirming, setConfirming] = useState(false);
  const { deleting, remove } = useDeleting(message);
  const { author, replyUrl } = message;

  // The page of a sent message may only name its author, who is the member.
  const recipient: UserRef | null =
    folder === 'in' ? null : (listed?.member ?? (author.id === member.id ? null : author));
  const reply = messageTarget(replyUrl ?? '');
  const canReply =
    reply?.kind === 'reply' && (folder === 'in' || reply.memberId !== member.id);

  const actions: MenuAction[] = [];
  const { id, name } = recipient ?? author;
  if (id !== null) {
    actions.push({
      title: strings.profile.title,
      icon: 'account',
      onPress: () => openProfile(id, name),
    });
  }
  if (message.deleteUrl) {
    actions.push({
      title: strings.messages.delete,
      icon: 'delete',
      onPress: () => setConfirming(true),
    });
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: strings.messages.title,
          headerRight: () => (
            <>
              {canReply ? (
                <HeaderAction
                  icon="reply"
                  label={strings.posting.reply}
                  disabled={deleting}
                  onPress={() => openMessageForm(reply.url)}
                />
              ) : null}
              {actions.length > 0 ? <OverflowMenu actions={actions} /> : null}
            </>
          ),
        }}
      />
      {deleting ? <ProgressBar indeterminate /> : null}
      <ScrollView testID="message" contentContainerStyle={{ paddingBottom: 8 + insets.bottom }}>
        <Text variant="titleLarge" style={styles.subject}>
          {message.subject}
        </Text>
        <MessageHeader message={message} recipient={recipient} />
        <View style={[cardStyles.middle, { backgroundColor: colors.elevation.level1 }]}>
          <BlockPathContext value={`message-${message.id}`}>
            <PostBody blocks={message.body} />
          </BlockPathContext>
        </View>
        <PostFooter post={{ edited: null, signature: message.signature }} />
      </ScrollView>
      {confirming ? (
        <DeleteDialog
          onDismiss={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            void remove();
          }}
        />
      ) : null}
    </>
  );
}

interface MessageHeaderProps {
  message: PrivateMessage;
  /** Null for a message that the member received. */
  recipient: UserRef | null;
}

function MessageHeader({ message: { author, date }, recipient }: MessageHeaderProps) {
  const { messages } = useStrings();
  const { colors } = useTheme();
  // The page shows only one member's avatar and group.
  const isShown = recipient === null || recipient.id === author.id;
  return (
    <View style={[cardStyles.top, styles.header, { backgroundColor: colors.elevation.level1 }]}>
      <MemberAvatar url={isShown ? author.avatarUrl : null} size={AVATAR_SIZE} />
      <View style={styles.names}>
        <Text variant="titleSmall" numberOfLines={1}>
          {recipient ? messages.to(recipient.name) : messages.from(author.name)}
        </Text>
        {isShown && author.group ? (
          <Text variant="labelSmall" numberOfLines={1} style={{ color: colors.onSurfaceVariant }}>
            {author.group}
          </Text>
        ) : null}
        {date !== null ? (
          <View style={styles.date}>
            <PostDate date={date} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function useDeleting(message: PrivateMessage) {
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const remove = async () => {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    const result = await deleteMessage(message);
    const { messages, stillBlocked } = getStrings();
    if (result.kind === 'deleted') {
      removeFromLists(queryClient, message.id);
      snackbarMessage.set(messages.deleted);
      if (mounted.current) router.back();
      return;
    }
    busy.current = false;
    setDeleting(false);
    if (result.kind === 'blocked' && !result.afterVerification && mounted.current) {
      // After the check the member decides whether to delete it again.
      openVerification(result.url);
    } else if (result.kind === 'blocked' && result.afterVerification) {
      snackbarMessage.set(stillBlocked);
    } else {
      const reason = result.kind === 'refused' ? `\n${result.message}` : '';
      snackbarMessage.set(messages.deleteFailed + reason);
    }
  };

  return { deleting, remove };
}

const styles = StyleSheet.create({
  subject: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12 },
  names: { flex: 1, paddingVertical: 10 },
  // Keeps the area that reacts to a press as narrow as the date.
  date: { flexDirection: 'row' },
});
