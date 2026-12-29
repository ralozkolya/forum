import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { SearchPageAnswer } from '@/api/search';
import type { ForumPage, TopicSummary } from '@/models/types';

import { SEARCH_KEY } from './queryClient';

/** Clears the topic's marker in every list that holds it, without requesting any of them. */
export function markTopicRead(client: QueryClient, topicId: number): void {
  const isUnread = ({ id, unread }: TopicSummary) => id === topicId && unread;
  const read = (topic: TopicSummary): TopicSummary =>
    isUnread(topic) ? { ...topic, unread: false, firstUnreadUrl: null } : topic;

  // Undefined leaves a list as it is.
  client.setQueriesData<InfiniteData<ForumPage, number>>({ queryKey: ['forum'] }, (data) =>
    data?.pages.some(({ topics }) => topics.some(isUnread))
      ? { ...data, pages: data.pages.map((page) => ({ ...page, topics: page.topics.map(read) })) }
      : undefined,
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
