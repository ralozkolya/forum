import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { lastPageOffset } from '@/api';
import type { PostingTarget } from '@/api/actionUrl';
import type { PostResult } from '@/api/posting';
import type { ForumPage, TopicPage } from '@/models/types';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';

type Posted = Extract<PostResult, { kind: 'posted' }>;

/** Where the page that a new reply is on starts, from what is known of the topic. */
function lastKnownOffset(client: QueryClient, topicId: number): number {
  const pages = client.getQueriesData<TopicPage>({ queryKey: ['topic', topicId] });
  const known = pages
    .flatMap(([, page]) => (page ? [page.pagination] : []))
    .sort((a, b) => b.totalItems - a.totalItems)[0];
  return known ? lastPageOffset(known.totalItems + 1, known.perPage) : 0;
}

/** Leaves the compose screen for the new post. */
export function showPosted(client: QueryClient, target: PostingTarget, posted: Posted): void {
  const { topicId, postId } = posted;
  const isNew = target.kind === 'newTopic';
  const offset = posted.offset ?? (isNew ? 0 : lastKnownOffset(client, topicId));
  const pathname = '/topic/[id]' as const;
  const params = {
    id: String(topicId),
    ...(postId === null ? { offset: String(offset) } : { post: String(postId) }),
  };
  // Without a reload yet: the topic screen below is about to leave the page it shows.
  void client.invalidateQueries({ queryKey: ['topic', topicId], refetchType: 'none' });
  if (isNew) {
    router.replace({ pathname, params });
    // A reload of the list requests every page it holds, so it keeps only the first one.
    client.setQueriesData<InfiniteData<ForumPage, number>>(
      { queryKey: ['forum', target.forumId] },
      (data) =>
        data && { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) },
    );
    void client.invalidateQueries({ queryKey: ['forum', target.forumId] });
  } else {
    router.dismissTo({ pathname, params });
    // When the screen already shows this very page, nothing else would load it again.
    if (postId === null) {
      const queryKey = ['topic', topicId, offset];
      void client.refetchQueries({ queryKey, exact: true, type: 'active' });
    }
  }
  const { posted: added, topicCreated } = getStrings().posting;
  snackbarMessage.set(isNew ? topicCreated : added);
}
