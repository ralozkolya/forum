import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { memberSession } from '@/api/memberSession';
import { fetchSubscriptions } from '@/api/subscriptions';

import { ONLY_WHEN_ASKED, SUBSCRIPTIONS_KEY } from './queryClient';

const MAX_AGE_MS = 60_000;

export type SubscriptionKind = 'topics' | 'sections';

export const subscriptionsOptions = (memberId: number | null) =>
  queryOptions({
    queryKey: [SUBSCRIPTIONS_KEY, memberId],
    queryFn: ({ signal }) => fetchSubscriptions(signal),
    ...ONLY_WHEN_ASKED,
    staleTime: MAX_AGE_MS,
    // Opening the menu of a topic or a section repeats a request that failed.
    retryOnMount: true,
  });

export async function reloadSubscriptions(client: QueryClient): Promise<void> {
  const member = memberSession.store.get();
  if (!member) return;
  const options = subscriptionsOptions(member.id);
  const { queryKey } = options;
  // An answer to an earlier request would lack the change.
  await client.cancelQueries({ queryKey });
  // Should the request fail, the next opening of the drawer asks again.
  await client.invalidateQueries({ queryKey, refetchType: 'none' });
  await client.prefetchQuery(options);
}

/** Removes the topic or the section from the list without requesting it. */
export async function removeSubscription(
  client: QueryClient,
  kind: SubscriptionKind,
  id: number,
): Promise<void> {
  const { queryKey } = subscriptionsOptions(memberSession.store.get()?.id ?? null);
  await client.cancelQueries({ queryKey });
  client.setQueryData(
    queryKey,
    (list) => list && { ...list, [kind]: list[kind].filter((item) => item.id !== id) },
  );
}

/** Drops every list but that of a member who has just signed in, which may be loading already. */
export const clearSubscriptions = (client: QueryClient): void =>
  client.removeQueries({
    queryKey: [SUBSCRIPTIONS_KEY],
    predicate: ({ queryKey }) => queryKey[1] !== memberSession.store.get()?.id,
  });
