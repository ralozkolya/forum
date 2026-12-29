import { Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Divider, ProgressBar, SegmentedButtons } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { memberSession } from '@/api/memberSession';
import { NEW_MESSAGE_LINK } from '@/api/messages';
import { MessageRow } from '@/components/messages/MessageRow';
import { Pager } from '@/components/Pager';
import { FAB_SPACE, WritingFab } from '@/components/posting/PostingFab';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/components/states';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { useMessageList } from '@/hooks/useMessages';
import { useStrings } from '@/lib/i18n';
import { openMessageForm } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { MessageFolder, MessageList, MessageSummary } from '@/models/types';

const keyExtractor = ({ id }: MessageSummary) => String(id);
const renderItem = ({ item }: { item: MessageSummary }) => <MessageRow message={item} />;

export default function MessagesScreen() {
  const strings = useStrings();
  const isMember = useStore(memberSession.store) !== null;
  return (
    <>
      <Stack.Screen options={{ title: strings.messages.title }} />
      {isMember ? <Folders /> : <EmptyState message={strings.errors.no_permission} />}
    </>
  );
}

function Folders() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const [{ folder, offset }, setPosition] = useState({ folder: 'in' as MessageFolder, offset: 0 });
  const query = useMessageList(folder, offset);
  const { data, error, isFetching, isPlaceholderData } = query;
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);
  const hasPager = data !== undefined && data.pagination.totalPages > 1;
  // The pager below the list takes care of it.
  const bottomInset = hasPager ? 0 : insets.bottom;
  return (
    <>
      <SegmentedButtons
        style={styles.folders}
        value={folder}
        onValueChange={(next) => {
          if (next !== folder) setPosition({ folder: next as MessageFolder, offset: 0 });
        }}
        buttons={[
          { value: 'in', label: strings.messages.inbox, showSelectedCheck: true },
          { value: 'sent', label: strings.messages.sent, showSelectedCheck: true },
        ]}
      />
      {isPlaceholderData ? <ProgressBar indeterminate /> : null}
      <View style={styles.fill}>
        {data ? (
          <>
            {error ? (
              <InlineError message={strings.refreshFailed} error={error} onRetry={onRefresh} />
            ) : null}
            <FlatList
              // Remounting puts the new page at its top without scrolling through the old one.
              key={`${folder}-${data.pagination.offset}`}
              testID="messages"
              style={styles.fill}
              data={data.messages}
              keyExtractor={keyExtractor}
              renderItem={renderItem}
              ItemSeparatorComponent={Divider}
              ListEmptyComponent={<EmptyState message={strings.messages.empty} />}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
              contentContainerStyle={[styles.content, { paddingBottom: FAB_SPACE + bottomInset }]}
            />
          </>
        ) : error && !isFetching ? (
          <ErrorState error={error} onRetry={() => void query.refetch()} />
        ) : (
          <LoadingState />
        )}
        <WritingFab
          label={strings.messages.newMessage}
          icon="pencil"
          bottomInset={bottomInset}
          onPress={() => openMessageForm(NEW_MESSAGE_LINK)}
        />
      </View>
      {hasPager ? (
        <FolderPager
          list={data}
          requestedOffset={offset}
          onPage={(next) => setPosition({ folder, offset: next })}
        />
      ) : null}
    </>
  );
}

interface FolderPagerProps {
  list: MessageList;
  /** Of the page that may still be on its way while another one is shown. */
  requestedOffset: number;
  onPage: (offset: number) => void;
}

function FolderPager({ list: { pagination }, requestedOffset, onPage }: FolderPagerProps) {
  const { offset, currentPage, perPage, totalPages } = pagination;
  return (
    <Pager
      page={offset === requestedOffset ? currentPage : Math.floor(requestedOffset / perPage) + 1}
      totalPages={totalPages}
      onChange={(target) => onPage((target - 1) * perPage)}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  folders: { marginHorizontal: 16, marginVertical: 8 },
  content: { flexGrow: 1 },
});
