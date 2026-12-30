import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { IconButton, Tooltip } from 'react-native-paper';

import { fetchFirstUnread } from '@/api/unread';
import { useStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import type { TopicSummary } from '@/models/types';

interface Props {
  topic: Pick<TopicSummary, 'id' | 'firstUnreadUrl' | 'lastPageOffset'>;
  onOpen: (position: { offset: number; postId?: number }) => void;
}

export function FirstUnreadButton({ topic, onOpen }: Props) {
  const { firstUnread } = useStrings().forum;
  const [asking, setAsking] = useState(false);
  // Unlike the state, it also stops a second press that comes before the next render.
  const request = useRef<AbortController | null>(null);

  // An answer that comes after the member has gone elsewhere must not open anything.
  useFocusEffect(useCallback(() => () => request.current?.abort(), []));

  const press = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setAsking(true);
    const answer = await fetchFirstUnread(topic.id, topic.firstUnreadUrl, controller.signal);
    request.current = null;
    setAsking(false);
    if (controller.signal.aborted) return;
    if (answer.kind === 'found') {
      onOpen({ offset: answer.offset, postId: answer.postId ?? undefined });
    } else if (answer.kind === 'blocked' && !answer.afterVerification) {
      openVerification(answer.url);
    } else {
      onOpen({ offset: topic.lastPageOffset });
    }
  };

  return (
    <Tooltip title={firstUnread}>
      <IconButton
        icon="message-badge-outline"
        accessibilityLabel={firstUnread}
        accessibilityState={{ busy: asking }}
        loading={asking}
        onPress={() => void press()}
      />
    </Tooltip>
  );
}
