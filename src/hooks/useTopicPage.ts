import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fetchPostOffset, fetchTopic } from '@/api';

import { requireId } from './requireId';

/** The page at the offset, or the one with the post when there is a post to look for. */
export function useTopicPage(id: number, offset: number, postId: number | null = null) {
  return useQuery({
    queryKey: postId === null ? ['topic', id, offset] : ['topic', id, 'post', postId],
    queryFn: async ({ signal }) =>
      fetchTopic(
        requireId(id),
        { offset: postId === null ? offset : await fetchPostOffset(id, postId, signal) },
        signal,
      ),
    placeholderData: keepPreviousData,
  });
}
