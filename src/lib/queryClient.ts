import { QueryClient, type Query } from '@tanstack/react-query';

import { ForumError } from '@/models/types';

/** Starts the keys of everything the search screens request. */
export const SEARCH_KEY = 'search';

export const isSearchQuery = ({ queryKey }: Pick<Query, 'queryKey'>) => queryKey[0] === SEARCH_KEY;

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
        // A search that failed for another reason is only repeated by its own button.
        (!isSearchQuery(query) || isBlocked(query.state.error)),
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
