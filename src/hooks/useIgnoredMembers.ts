import { useQuery } from '@tanstack/react-query';

import { fetchIgnoredMembers } from '@/api';
import { memberSession } from '@/api/memberSession';
import { IGNORED_MEMBERS_KEY } from '@/lib/moderation';
import { useStore } from '@/lib/store';

export function useIgnoredMembers() {
  const isMember = useStore(memberSession.store) !== null;
  return useQuery({
    queryKey: IGNORED_MEMBERS_KEY,
    queryFn: ({ signal }) => fetchIgnoredMembers(signal),
    enabled: isMember,
  });
}
