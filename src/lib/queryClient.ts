import { QueryClient, type Query } from '@tanstack/react-query';

import { ForumError } from '@/models/types';

/** Starts the keys of everything the search screens request. */
export const SEARCH_KEY = 'search';
/** Starts the keys of the forum's forms for posting. */
export const POSTING_KEY = 'posting';

/** Whether the query may only run because someone asked for it. */
export const runsOnlyWhenAsked = ({ queryKey }: Pick<Query, 'queryKey'>) =>
  queryKey[0] === SEARCH_KEY || queryKey[0] === POSTING_KEY;

// The network mode matters too: by default a request made offline is sent when the network returns.
export const ONLY_WHEN_ASKED = {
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

function isTransient(error: Error): boolean {
  return !(error instanceof ForumError) || error.kind === 'network' || error.kind === 'http';
}

const isBlocked = (error: unknown) => error instanceof ForumError && error.kind === 'blocked';

// Repeats exactly the request that failed: a plain refetch of a forum list whose next page failed
// would request every loaded page again.
export async function retryFailedQueries(client: QueryClient): Promise<void> {
  const failed = client
    .getQueryCache()
    .findAll({
      type: 'active',
      predicate: (query) =>
        query.state.status === 'error' &&
        // One that failed for another reason is only repeated by its own button.
        (!runsOnlyWhenAsked(query) || isBlocked(query.state.error)),
    });
  await Promise.allSettled(
    failed.map((query) => query.fetch(undefined, { meta: query.state.fetchMeta ?? undefined })),
  );
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (failureCount, error) => failureCount < 1 && isTransient(error),
    },
  },
});
