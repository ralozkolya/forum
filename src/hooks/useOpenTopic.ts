import { useQueryClient } from '@tanstack/react-query';

import { openTopic } from '@/lib/navigation';
import type { TopicSummary } from '@/models/types';

/** Opens a topic from its row in a list. */
export function useOpenTopic({ id, title, unread }: Pick<TopicSummary, 'id' | 'title' | 'unread'>) {
  const queryClient = useQueryClient();
  return (position?: { offset: number; postId?: number }) => {
    // Pages loaded before the new posts would hide them, and the forum would not learn of the visit.
    if (unread) {
      void queryClient.invalidateQueries({ queryKey: ['topic', id], refetchType: 'none' });
    }
    openTopic(id, { title, ...position });
  };
}
