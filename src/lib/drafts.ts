import type { MessageTarget, PostingTarget } from '@/api/actionUrl';

// Unsent text, for as long as the app runs. By member, because another one may sign in.
const drafts = new Map<string, object>();

export function draftKey(memberId: number | null, target: PostingTarget): string {
  const place =
    target.kind === 'newTopic'
      ? `forum-${target.forumId}`
      : target.kind === 'quote'
        ? `post-${target.postId}`
        : target.kind === 'edit'
          ? `edit-${target.postId}`
          : `topic-${target.topicId}`;
  return `${memberId}-${place}`;
}

export function messageDraftKey(memberId: number | null, target: MessageTarget): string {
  const place =
    target.kind === 'new'
      ? 'new'
      : target.kind === 'to'
        ? `to-${target.memberId}`
        : `reply-${target.messageId}`;
  return `${memberId}-message-${place}`;
}

/** The key tells what kind of text it is. */
export const getDraft = <D extends object>(key: string): D | null =>
  (drafts.get(key) as D | undefined) ?? null;

export function keepDraft(key: string, draft: object | null): void {
  if (draft) drafts.set(key, draft);
  else drafts.delete(key);
}

export const clearDrafts = (): void => drafts.clear();
