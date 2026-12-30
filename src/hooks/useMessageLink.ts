import { messageTarget } from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import { useStore } from '@/lib/store';
import type { Member, UserRef } from '@/models/types';

// The forum's answer to a sign-in does not always tell the id.
export const isSameMember = (member: Member, { id, name }: UserRef) =>
  member.id === null ? name === member.name : id === member.id;

/** The forum's link for writing to the member, or null when there is nothing to offer. */
export function useMessageLink(link: string | null, user: UserRef): string | null {
  const member = useStore(memberSession.store);
  if (!member || !link) return null;
  const target = messageTarget(link);
  const isOwn = isSameMember(member, user);
  return !isOwn && target?.kind === 'to' && target.memberId === user.id ? link : null;
}
