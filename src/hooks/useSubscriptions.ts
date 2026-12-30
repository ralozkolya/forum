import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { memberSession } from '@/api/memberSession';
import { subscribe, unsubscribe, unsubscribeFromSection } from '@/api/subscriptions';
import { getStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { snackbarMessage, useStore } from '@/lib/store';
import {
  reloadSubscriptions,
  removeSubscription,
  subscriptionsOptions,
  type SubscriptionKind,
} from '@/lib/subscriptions';
import type { SubscribedSection, SubscribedTopic, SubscriptionForm } from '@/models/types';

/** Loads a missing list when mounted, and also replaces an old one when `asked` becomes true. */
export function useSubscriptions(asked = true) {
  const member = useStore(memberSession.store);
  return useQuery({
    ...subscriptionsOptions(member?.id ?? null),
    enabled: member !== null && asked,
  });
}

export type SubscriptionChange =
  | { kind: 'subscribe'; to: SubscriptionKind; trackUrl: string }
  | { kind: 'unsubscribe'; to: 'topics'; item: SubscribedTopic; form: SubscriptionForm }
  | { kind: 'unsubscribe'; to: 'sections'; item: SubscribedSection };

function send(wanted: SubscriptionChange) {
  if (wanted.kind === 'subscribe') return subscribe(wanted.trackUrl);
  return wanted.to === 'topics'
    ? unsubscribe(wanted.form, wanted.item.subscriptionId)
    : unsubscribeFromSection(wanted.item);
}

/** Belongs to the screen, because the menu is gone once an item is pressed. */
export function useSubscribing() {
  const queryClient = useQueryClient();
  const [changing, setChanging] = useState(false);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const change = async (wanted: SubscriptionChange) => {
    if (busy.current) return;
    busy.current = true;
    setChanging(true);
    const result = await send(wanted);
    if (wanted.kind === 'unsubscribe' && result.kind === 'unsubscribed') {
      await removeSubscription(queryClient, wanted.to, wanted.item.id);
    }
    busy.current = false;
    setChanging(false);

    const { subscriptions, stillBlocked } = getStrings();
    if (result.kind === 'unsubscribed') {
      snackbarMessage.set(subscriptions.unsubscribed);
    } else if (result.kind === 'subscribed' || result.kind === 'already') {
      const [added, already] =
        wanted.to === 'topics'
          ? [subscriptions.subscribed, subscriptions.alreadySubscribed]
          : [subscriptions.sectionSubscribed, subscriptions.sectionAlreadySubscribed];
      snackbarMessage.set(result.kind === 'already' ? already : added);
      await reloadSubscriptions(queryClient);
    } else if (result.kind === 'blocked' && !result.afterVerification && mounted.current) {
      // After the check the member decides whether to press again.
      openVerification(result.url);
    } else if (result.kind === 'blocked' && result.afterVerification) {
      snackbarMessage.set(stillBlocked);
    } else {
      const reason = result.kind === 'refused' ? `\n${result.message}` : '';
      snackbarMessage.set(subscriptions[`${wanted.kind}Failed`] + reason);
    }
  };

  return { changing, change };
}
