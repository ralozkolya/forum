import { messageTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import { useStore } from '@/lib/store';
import type { UserRef } from '@/models/types';

/** The forum's link for writing to the member, or null when there is nothing to offer. */
export function useMessageLink(link: string | null, { id, name }: UserRef): string | null {
  const member = useStore(memberSession.store);
  if (!member || !link) return null;
  const isOwn = member.id === null ? name === member.name : id === member.id;
  const target = messageTarget(link);
  return !isOwn && target?.kind === 'to' && target.memberId === id ? link : null;
}
