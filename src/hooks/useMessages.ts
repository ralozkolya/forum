import { useQuery } from '@tanstack/react-query';

import { memberSession } from '@/api/memberSession';
import { fetchMessage, fetchMessageForm, fetchMessageList } from '@/api/messages';
import { listKey, markMessageRead } from '@/lib/messages';
import { MESSAGES_KEY, ONLY_WHEN_ASKED } from '@/lib/queryClient';
import { useStore } from '@/lib/store';
import type { MessageFolder } from '@/models/types';

// Opening a screen is what asks for its content, every time. Nothing is kept once it is left.
const WHILE_OPEN = { ...ONLY_WHEN_ASKED, retryOnMount: true, gcTime: 0 };

export function useMessageList(folder: MessageFolder, offset: number) {
  const member = useStore(memberSession.store);
  const memberId = member?.id ?? null;
  return useQuery({
    queryKey: listKey(memberId, folder, offset),
    queryFn: ({ signal }) => fetchMessageList(folder, offset, signal),
    enabled: member !== null,
    ...WHILE_OPEN,
    // Another page of the same folder, but never another folder's messages or another member's.
    placeholderData: (previous, query) =>
      query?.queryKey[2] === memberId && query?.queryKey[3] === folder ? previous : undefined,
  });
}

export function useMessage(link: string) {
  const member = useStore(memberSession.store);
  return useQuery({
    queryKey: [MESSAGES_KEY, 'message', member?.id ?? null, link],
    queryFn: async ({ client, signal }) => {
      const message = await fetchMessage(link, signal);
      markMessageRead(client, message.id);
      return message;
    },
    enabled: member !== null,
    ...WHILE_OPEN,
  });
}

export function useMessageForm(link: string) {
  const member = useStore(memberSession.store);
  return useQuery({
    queryKey: [MESSAGES_KEY, 'form', member?.id ?? null, link],
    queryFn: ({ signal }) => fetchMessageForm(link, signal),
    enabled: member !== null,
    ...WHILE_OPEN,
  });
}
