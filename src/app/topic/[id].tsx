import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { ProgressBar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { lastPageOffset, POSTS_PER_PAGE, topicUrl } from '@/api';
import { memberSession } from '@/api/memberSession';
import { OverflowMenu } from '@/components/OverflowMenu';
import { Pager } from '@/components/Pager';
import { RevealContext } from '@/components/post/HiddenPost';
import { buildTopicItems, TopicListRow, type TopicListItem } from '@/components/post/TopicListRow';
import { FAB_SPACE, PostingFab, usePostingLink } from '@/components/posting/PostingFab';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/components/states';
import { SubscriptionMenuItem } from '@/components/SubscriptionMenuItem';
import { IgnoringContext, useIgnoring } from '@/hooks/useIgnoring';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { PollVotingContext, usePollVoting } from '@/hooks/usePollVoting';
import { useScrollToItem } from '@/hooks/useScrollToItem';
import { useSubscribing } from '@/hooks/useSubscriptions';
import { useTopicPage } from '@/hooks/useTopicPage';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, shareUrl } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { TopicPage } from '@/models/types';

const keyExtractor = (item: TopicListItem) => item.key;
const renderItem = ({ item }: { item: TopicListItem }) => <TopicListRow item={item} />;

function parseOffset(value: string | undefined): number {
  const offset = Number(value);
  return Number.isInteger(offset) && offset > 0 ? offset : 0;
}

export default function TopicScreen() {
  const strings = useStrings();
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    offset?: string;
    post?: string;
  }>();
  const id = Number(params.id);
  const offset = parseOffset(params.offset);
  // Zero, like for the offset, is what anything but a number becomes.
  const postId = parseOffset(params.post) || null;
  const query = useTopicPage(id, params.offset === undefined ? null : offset, postId);
  const { data, error, isPlaceholderData } = query;
  const voting = usePollVoting(id, data);
  const ignoring = useIgnoring();
  const isMember = useStore(memberSession.store) !== null;
  const { changing, change } = useSubscribing();
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);

  const title = data?.topic.title ?? params.title ?? strings.topic.title;
  const trackUrl = isMember ? data?.trackUrl : null;
  const url = topicUrl(id, postId === null ? offset : data?.pagination.offset);

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <OverflowMenu
              actions={[
                {
                  title: strings.openInBrowser,
                  icon: 'open-in-new',
                  onPress: () => void openInBrowser(url),
                },
                {
                  title: strings.share,
                  icon: 'share-variant',
                  onPress: () => void shareUrl(url, title),
                },
                { title: strings.refresh, icon: 'refresh', onPress: onRefresh },
              ]}
              moreItems={(close) =>
                trackUrl ? (
                  <SubscriptionMenuItem
                    kind="topics"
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
          ),
        }}
      />
      {data ? (
        <>
          {isPlaceholderData ? <ProgressBar indeterminate /> : null}
          {error ? (
            <InlineError message={strings.refreshFailed} error={error} onRetry={onRefresh} />
          ) : null}
          <PollVotingContext value={voting}>
            <IgnoringContext value={ignoring}>
              <PostList
                // Remounting puts the new page at its top without scrolling through the old one.
                // The same goes for a post to open it at, once the page has it.
                key={`${data.pagination.offset}-${data.posts.some(({ id }) => id === postId) ? postId : ''}`}
                page={data}
                postId={postId}
                refreshing={refreshing}
                onRefresh={onRefresh}
              />
            </IgnoringContext>
          </PollVotingContext>
          <TopicPager page={data} offset={offset} pending={isPlaceholderData} />
        </>
      ) : error ? (
        <ErrorState error={error} url={url} onRetry={() => void query.refetch()} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

interface PostListProps {
  page: TopicPage;
  /** The post to open the page at. */
  postId: number | null;
  refreshing: boolean;
  onRefresh: () => void;
}

function PostList({ page, postId, refreshing, onRefresh }: PostListProps) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const [revealed, setRevealed] = useState<number[]>([]);
  // A member who is ignored again later is hidden again.
  const stillIgnored = revealed.filter((id) =>
    page.posts.some(({ author, ignored }) => ignored && author.id === id),
  );
  if (stillIgnored.length < revealed.length) setRevealed(stillIgnored);
  const items = useMemo(() => buildTopicItems(page, revealed), [page, revealed]);
  const replyLink = usePostingLink(page.replyUrl);
  // The pager below the list takes care of it.
  const bottomInset = page.pagination.totalPages > 1 ? 0 : insets.bottom;
  // A post's first row, whatever it is: the author hidden by the member has another one.
  const scrolling = useScrollToItem<TopicListItem>(
    postId === null ? 0 : items.findIndex(({ key }) => key.startsWith(`${postId}-`)),
  );
  return (
    <RevealContext value={(id) => setRevealed([...revealed, id])}>
      <View style={{ flex: 1 }}>
        <FlatList
          {...scrolling}
          testID="post-list"
          style={{ flex: 1 }}
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          windowSize={11}
          ListFooterComponent={
            page.posts.length === 0 ? <EmptyState message={strings.topic.empty} /> : undefined
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={{ paddingBottom: (replyLink ? FAB_SPACE : 8) + bottomInset }}
        />
        {replyLink ? (
          <PostingFab
            link={replyLink}
            label={strings.posting.reply}
            icon="reply"
            bottomInset={bottomInset}
          />
        ) : null}
      </View>
    </RevealContext>
  );
}

interface TopicPagerProps {
  page: TopicPage;
  offset: number;
  pending: boolean;
}

function TopicPager({ page, offset, pending }: TopicPagerProps) {
  const { currentPage, totalItems, totalPages } = page.pagination;
  const perPage = page.pagination.perPage || POSTS_PER_PAGE;
  if (totalPages <= 1) return null;

  const goTo = (target: number) => {
    const next =
      target >= totalPages ? lastPageOffset(totalItems, perPage) : (target - 1) * perPage;
    router.setParams({ offset: String(next), post: undefined });
  };
  // While the next page loads the data is still the previous page's; show the requested number.
  const shownPage = pending
    ? Math.min(totalPages, Math.floor(offset / perPage) + 1)
    : currentPage;
  return <Pager page={shownPage} totalPages={totalPages} onChange={goTo} />;
}
