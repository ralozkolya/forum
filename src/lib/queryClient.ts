import { QueryClient } from '@tanstack/react-query';

import { ForumError } from '@/models/types';

function isTransient(error: Error): boolean {
  return !(error instanceof ForumError) || error.kind === 'network' || error.kind === 'http';
}

// Repeats exactly the request that failed: a plain refetch of a forum list whose next page failed
// would request every loaded page again.
export async function retryFailedQueries(client: QueryClient): Promise<void> {
  const failed = client
    .getQueryCache()
    .findAll({ type: 'active', predicate: ({ state }) => state.status === 'error' });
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
