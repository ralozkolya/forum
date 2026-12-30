import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import { lastPageOffset } from '@/api';
import type { PostingTarget } from '@/api/actionUrl';
import type { PostResult } from '@/api/posting';
import type { ForumPage, TopicPage } from '@/models/types';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';
import type { Strings } from './strings';

type Posted = Extract<PostResult, { kind: 'posted' }>;

/** What the member is told about each kind of form. */
export function postingTexts(target: PostingTarget | null, { posting }: Strings) {
  if (target?.kind === 'edit') {
    return {
      title: posting.editPost,
      send: posting.save,
      sent: posting.edited,
      failed: posting.editFailed,
      unsure: posting.editUnsure,
      formFailed: posting.editFormFailed,
      discardTitle: posting.discardChangesTitle,
    };
  }
  const isNew = target?.kind === 'newTopic';
  return {
    title: isNew ? posting.newTopic : posting.reply,
    send: posting.send,
    sent: isNew ? posting.topicCreated : posting.posted,
    failed: posting.failed,
    unsure: posting.unsure,
    formFailed: posting.formFailed,
    discardTitle: posting.discardTitle,
  };
}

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
    // When the screen already shows this very page, or was opened at the post that is now changed,
    // nothing else would load it again.
    const queryKey = ['topic', topicId, ...(postId === null ? [offset] : ['post', postId])];
    void client.refetchQueries({ queryKey, exact: true, type: 'active' });
  }
  snackbarMessage.set(postingTexts(target, getStrings()).sent);
}
