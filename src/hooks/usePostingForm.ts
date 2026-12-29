import { useQuery } from '@tanstack/react-query';

import { memberSession } from '@/api/memberSession';
import { fetchPostingForm } from '@/api/posting';
import { ONLY_WHEN_ASKED, POSTING_KEY } from '@/lib/queryClient';
import { useStore } from '@/lib/store';

export function usePostingForm(link: string) {
  const member = useStore(memberSession.store);
  return useQuery({
    queryKey: [POSTING_KEY, 'form', member?.id ?? null, link],
    queryFn: ({ signal }) => fetchPostingForm(link, signal),
    enabled: member !== null,
    ...ONLY_WHEN_ASKED,
    // Opening the screen is what asks for the form, every time.
    retryOnMount: true,
    gcTime: 0,
  });
}
