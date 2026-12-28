import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchForum } from '@/api';
import type { ForumPage, SortDirection, TopicSortKey, TopicSummary } from '@/models/types';

import { requireId } from './requireId';

export interface TopicSort {
  key: TopicSortKey;
  direction: SortDirection;
}

function splitTopics(pages: ForumPage[]) {
  const seen = new Set<number>();
  const pinned: TopicSummary[] = [];
  const topics: TopicSummary[] = [];
  for (const topic of pages.flatMap((page) => page.topics)) {
    if (seen.has(topic.id)) continue;
    seen.add(topic.id);
    (topic.pinned ? pinned : topics).push(topic);
  }
  return { pinned, topics };
}

export function useForumTopics(id: number, sort: TopicSort) {
  const queryClient = useQueryClient();
  const queryKey = ['forum', id, sort.key, sort.direction];

  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam, signal }) =>
      fetchForum(
        requireId(id),
        { offset: pageParam, sortKey: sort.key, sortDirection: sort.direction },
        signal,
      ),
    initialPageParam: 0,
    getNextPageParam: ({ pagination: { offset, perPage, totalItems }, topics }) =>
      topics.length > 0 && offset + perPage < totalItems ? offset + perPage : undefined,
    placeholderData: keepPreviousData,
    // An automatic refetch would re-request every loaded page at once; only refresh() reloads.
    staleTime: Infinity,
  });

  const pages = query.data?.pages;
  const { pinned, topics } = useMemo(() => splitTopics(pages ?? []), [pages]);

  const refresh = () => {
    queryClient.setQueryData<InfiniteData<ForumPage, number>>(
      queryKey,
      (data) =>
        data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );
    return query.refetch();
  };

  return { query, firstPage: pages?.[0], pinned, topics, refresh };
}
