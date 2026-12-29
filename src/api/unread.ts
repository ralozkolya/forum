import { parseRefreshTarget, queryId } from '@/parsers/html';

import { firstUnreadPage } from './actionUrl';
import { forumAddress, unfinished, type Unfinished } from './auth';
import { fetchUnfollowed } from './client';
import { memberSession } from './memberSession';
import { homeUrl, parseForumLink } from './urls';

export type FirstUnread = { kind: 'found'; offset: number; postId: number | null } | Unfinished;

const FAILED = { kind: 'failed' } as const;

/**
 * Asks the forum once where the topic's first unread post is, without going there.
 * Takes the link of the topic's row, if it had one.
 */
export async function fetchFirstUnread(
  topicId: number,
  link: string | null,
  signal?: AbortSignal,
): Promise<FirstUnread> {
  if (!memberSession.store.get()) return FAILED;
  // robots.txt closes this address to crawlers. Here a member has pressed the button for it.
  const ownAddress = `https://forum.ge/?showtopic=${topicId}&view=getnewpost`;
  try {
    const { redirect, html } = await fetchUnfollowed(
      firstUnreadPage(link ?? '', topicId) ?? ownAddress,
      signal,
    );
    const target = forumAddress(redirect ?? parseRefreshTarget(html) ?? '');
    const post = target && parseForumLink(target);
    if (!post || post.kind !== 'topic' || post.id !== topicId) return FAILED;
    // Not the link's own offset, which is that of a guest's pages.
    const offset = queryId(target, 'st');
    if (offset === null && post.postId === null) return FAILED;
    return { kind: 'found', offset: offset ?? 0, postId: post.postId };
  } catch (error) {
    // Never this address: the browser check would open it.
    return unfinished(error, homeUrl());
  }
}
