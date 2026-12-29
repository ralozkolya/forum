import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';

import { memberSession } from '@/api/memberSession';
import { fetchSearchForm, fetchSearchPage } from '@/api/search';
import { SEARCH_KEY } from '@/lib/queryClient';
import { useStore } from '@/lib/store';

// A search may only be sent because someone pressed a button, so nothing here repeats by itself.
// The network mode matters too: by default a request made offline is sent when the network returns.
const ONLY_WHEN_ASKED = {
  staleTime: Infinity,
  gcTime: Infinity,
  retry: false,
  retryOnMount: false,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  refetchInterval: false,
  networkMode: 'always',
} as const;

// The form differs between members, who can see different forums.
export const searchFormOptions = (memberId: number | null) =>
  queryOptions({
    queryKey: [SEARCH_KEY, 'form', memberId],
    queryFn: ({ signal }) => fetchSearchForm(signal),
    ...ONLY_WHEN_ASKED,
    // Opening the screen is what asks for the form.
    retryOnMount: true,
  });

export interface ResultsPosition {
  /** The address of the page without its offset, as the results themselves give it. */
  address: string;
  offset: number;
}

export const searchPageOptions = (url: string, { address, offset }: ResultsPosition) =>
  queryOptions({
    // By the address of the search, because the pages link to each other in different ways.
    queryKey: [SEARCH_KEY, 'results', url, offset],
    queryFn: ({ signal }) => fetchSearchPage(address, offset, signal),
    ...ONLY_WHEN_ASKED,
  });

export function useSearchForm() {
  const member = useStore(memberSession.store);
  return useQuery({ ...searchFormOptions(member?.id ?? null), enabled: member !== null });
}

export function useSearchPage(url: string, position: ResultsPosition) {
  return useQuery({ ...searchPageOptions(url, position), placeholderData: keepPreviousData });
}
