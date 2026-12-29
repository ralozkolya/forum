import type { PostingTarget } from '@/api/actionUrl';
import type { Draft } from '@/api/posting';

// Unsent text, for as long as the app runs. By member, because another one may sign in.
const drafts = new Map<string, Draft>();

export function draftKey(memberId: number | null, target: PostingTarget): string {
  const place =
    target.kind === 'newTopic'
      ? `forum-${target.forumId}`
      : target.kind === 'quote'
        ? `post-${target.postId}`
        : `topic-${target.topicId}`;
  return `${memberId}-${place}`;
}

export const getDraft = (key: string): Draft | null => drafts.get(key) ?? null;

export function keepDraft(key: string, draft: Draft | null): void {
  if (draft) drafts.set(key, draft);
  else drafts.delete(key);
}

export const clearDrafts = (): void => drafts.clear();
