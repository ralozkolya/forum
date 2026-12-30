import { useSubscriptions } from '@/hooks/useSubscriptions';

/** Loads the member's list at launch and after a sign-in. A failure only shows in the drawer. */
export function SubscriptionsPreload() {
  useSubscriptions();
  return null;
}
