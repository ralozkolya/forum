import type { QueryClient } from '@tanstack/react-query';

import type { MessageFolder, MessageList, MessageSummary } from '@/models/types';

import { MESSAGES_KEY } from './queryClient';

export const LISTS_KEY = [MESSAGES_KEY, 'list'];

export const listKey = (memberId: number | null, folder: MessageFolder, offset: number) => [
  ...LISTS_KEY,
  memberId,
  folder,
  offset,
];

const hasMessage = (list: MessageList | undefined, id: number) =>
  list?.messages.some((message) => message.id === id) ?? false;

// Undefined leaves a list as it is.
const editLists = (
  client: QueryClient,
  id: number,
  edit: (messages: MessageSummary[]) => MessageSummary[],
) =>
  client.setQueriesData<MessageList>({ queryKey: LISTS_KEY }, (list) =>
    list && hasMessage(list, id) ? { ...list, messages: edit(list.messages) } : undefined,
  );

/** What the list that led to the message says about it. */
export const listedMessage = (client: QueryClient, id: number): MessageSummary | null =>
  client
    .getQueriesData<MessageList>({ queryKey: LISTS_KEY })
    .flatMap(([, list]) => list?.messages ?? [])
    .find((message) => message.id === id) ?? null;

/** Clears the message's mark in the lists, without requesting any of them. */
export function markMessageRead(client: QueryClient, id: number): void {
  editLists(client, id, (messages) =>
    messages.map((message) =>
      message.id === id && message.unread ? { ...message, unread: false } : message,
    ),
  );
}

export function removeFromLists(client: QueryClient, id: number): void {
  editLists(client, id, (messages) => messages.filter((message) => message.id !== id));
}

/** Loads the sent messages again if the member is looking at them. No other list is kept. */
export function reloadSentMessages(client: QueryClient): void {
  void client.refetchQueries({
    queryKey: LISTS_KEY,
    type: 'active',
    predicate: ({ queryKey }) => queryKey[3] === ('sent' satisfies MessageFolder),
  });
}

/** Messages are for the member's eyes only, so nothing of them outlives the session. */
export const clearMessages = (client: QueryClient): void =>
  client.removeQueries({ queryKey: [MESSAGES_KEY] });
