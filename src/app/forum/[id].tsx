import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, SectionList, StyleSheet } from 'react-native';
import { ActivityIndicator, Divider, ProgressBar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { forumUrl } from '@/api';
import { memberSession } from '@/api/memberSession';
import { ForumRow } from '@/components/ForumRow';
import { OverflowMenu } from '@/components/OverflowMenu';
import { FAB_SPACE, PostingFab, usePostingLink } from '@/components/posting/PostingFab';
import { SectionHeader } from '@/components/SectionHeader';
import { SortMenu } from '@/components/SortMenu';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/components/states';
import { SubscriptionMenuItem } from '@/components/SubscriptionMenuItem';
import { TopicRow } from '@/components/TopicRow';
import { useForumTopics, type TopicSort } from '@/hooks/useForumTopics';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { useSubscribing } from '@/hooks/useSubscriptions';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, openSearch } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { ForumSummary, TopicSummary } from '@/models/types';

type Row = { type: 'forum'; forum: ForumSummary } | { type: 'topic'; topic: TopicSummary };

const keyExtractor = (row: Row) =>
  row.type === 'forum' ? `forum-${row.forum.id}` : `topic-${row.topic.id}`;
const renderItem = ({ item }: { item: Row }) =>
  item.type === 'forum' ? <ForumRow forum={item.forum} compact /> : <TopicRow topic={item.topic} />;
const topicRow = (topic: TopicSummary): Row => ({ type: 'topic', topic });

export default function ForumScreen() {
  const strings = useStrings();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const id = Number(params.id);
  const [sort, setSort] = useState<TopicSort>({ key: 'last_post', direction: 'desc' });
  const { query, firstPage, pinned, topics, refresh } = useForumTopics(id, sort);
  const isMember = useStore(memberSession.store) !== null;
  const { changing, change } = useSubscribing();
  const trackUrl = isMember ? firstPage?.trackUrl : null;

  return (
    <>
      <Stack.Screen
        options={{
          title: firstPage?.forum.name ?? params.name ?? strings.forum.title,
          headerRight: () => (
            <>
              <SortMenu sort={sort} onChange={setSort} />
              <OverflowMenu
                actions={[
                  {
                    title: strings.search.searchInForum,
                    icon: 'magnify',
                    onPress: () => openSearch(id),
                  },
                  {
                    title: strings.openInBrowser,
                    icon: 'open-in-new',
                    onPress: () => void openInBrowser(forumUrl(id)),
                  },
                ]}
                moreItems={(close) =>
                  trackUrl ? (
                    <SubscriptionMenuItem
                      kind="sections"
                      id={id}
                      trackUrl={trackUrl}
                      changing={changing}
                      onChange={(wanted) => {
                        close();
                        void change(wanted);
                      }}
                    />
                  ) : null
                }
              />
            </>
          ),
        }}
      />
      {firstPage ? (
        <TopicList
          key={`${sort.key}-${sort.direction}`}
          query={query}
          subforums={firstPage.subforums}
          pinned={pinned}
          topics={topics}
          refresh={refresh}
          newTopicUrl={firstPage.newTopicUrl}
        />
      ) : query.error ? (
        <ErrorState
          error={query.error}
          url={forumUrl(id)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

type ForumTopics = ReturnType<typeof useForumTopics>;

interface TopicListProps extends Pick<ForumTopics, 'query' | 'pinned' | 'topics' | 'refresh'> {
  subforums: ForumSummary[];
  newTopicUrl: string | null;
}

function TopicList({
  query,
  subforums,
  pinned,
  topics,
  refresh,
  newTopicUrl,
}: TopicListProps) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const newTopicLink = usePostingLink(newTopicUrl);
  const { refreshing, onRefresh } = useManualRefresh(refresh);
  const { isFetchNextPageError, isFetchingNextPage, isPlaceholderData } = query;

  const sections = [
    {
      key: 'subforums',
      title: strings.forum.subforums,
      data: subforums.map((forum): Row => ({ type: 'forum', forum })),
    },
    { key: 'pinned', title: strings.forum.pinned, data: pinned.map(topicRow) },
    { key: 'topics', title: strings.forum.topics, data: topics.map(topicRow) },
  ].filter(({ data }) => data.length > 0);
  const hasTopics = pinned.length + topics.length > 0;

  const loadMore = () => {
    if (query.hasNextPage && !query.isFetching && !query.isError && !isPlaceholderData) {
      void query.fetchNextPage();
    }
  };

  return (
    <>
      {isPlaceholderData ? <ProgressBar indeterminate /> : null}
      <SectionList
        testID="topic-list"
        sections={sections}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        renderSectionHeader={({ section }) =>
          sections.length > 1 ? <SectionHeader title={section.title} /> : null
        }
        stickySectionHeadersEnabled={false}
        ItemSeparatorComponent={Divider}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          query.isError && !isFetchNextPageError ? (
            <InlineError
              message={strings.refreshFailed}
              error={query.error}
              onRetry={onRefresh}
            />
          ) : undefined
        }
        ListFooterComponent={
          isFetchNextPageError ? (
            <InlineError
              message={strings.loadMoreFailed}
              error={query.error}
              onRetry={() => void query.fetchNextPage()}
            />
          ) : isFetchingNextPage ? (
            <ActivityIndicator style={styles.footer} accessibilityLabel={strings.loading} />
          ) : hasTopics ? undefined : (
            <EmptyState message={strings.forum.empty} />
          )
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: insets.bottom + (newTopicLink ? FAB_SPACE : 0),
        }}
      />
      {newTopicLink ? (
        <PostingFab
          link={newTopicLink}
          label={strings.posting.newTopic}
          icon="plus"
          bottomInset={insets.bottom}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  footer: { padding: 16 },
});
