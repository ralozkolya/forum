import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fetchPostOffset, fetchTopic } from '@/api';
import { markTopicRead } from '@/lib/unread';

import { requireId } from './requireId';

/** The page at the offset. When only a post is known, the forum is asked for the offset first. */
export function useTopicPage(id: number, offset: number | null, postId: number | null = null) {
  return useQuery({
    queryKey: postId === null ? ['topic', id, offset ?? 0] : ['topic', id, 'post', postId],
    queryFn: async ({ client, signal }) => {
      const start = offset ?? (postId === null ? 0 : await fetchPostOffset(id, postId, signal));
      const page = await fetchTopic(requireId(id), { offset: start }, signal);
      // Whichever page it is, the forum now takes the whole topic for read.
      markTopicRead(client, id);
      return page;
    },
    placeholderData: keepPreviousData,
  });
}
