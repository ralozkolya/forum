import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { SearchPageAnswer } from '@/api/search';
import type { ForumPage, SubscriptionList, TopicSummary } from '@/models/types';

import { SEARCH_KEY, SUBSCRIPTIONS_KEY } from './queryClient';

type Markable = Pick<TopicSummary, 'id' | 'unread' | 'firstUnreadUrl'>;

/** Clears the topic's marker in every list that holds it, without requesting any of them. */
export function markTopicRead(client: QueryClient, topicId: number): void {
  const isUnread = ({ id, unread }: Markable) => id === topicId && unread;
  const read = <T extends Markable>(topic: T): T =>
    isUnread(topic) ? { ...topic, unread: false, firstUnreadUrl: null } : topic;

  // Undefined leaves a list as it is.
  client.setQueriesData<InfiniteData<ForumPage, number>>({ queryKey: ['forum'] }, (data) =>
    data?.pages.some(({ topics }) => topics.some(isUnread))
      ? { ...data, pages: data.pages.map((page) => ({ ...page, topics: page.topics.map(read) })) }
      : undefined,
  );
  client.setQueriesData<SubscriptionList>({ queryKey: [SUBSCRIPTIONS_KEY] }, (list) =>
    list?.topics.some(isUnread) ? { ...list, topics: list.topics.map(read) } : undefined,
  );
  client.setQueriesData<SearchPageAnswer>({ queryKey: [SEARCH_KEY, 'results'] }, (data) =>
    data?.kind === 'page' &&
    data.page.results.some((result) => result.type === 'topic' && isUnread(result.topic))
      ? {
          ...data,
          page: {
            ...data.page,
            results: data.page.results.map((result) =>
              result.type === 'topic' ? { ...result, topic: read(result.topic) } : result,
            ),
          },
        }
      : undefined,
  );
}
