import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fetchTopic } from '@/api';

import { requireId } from './requireId';

export function useTopicPage(id: number, offset: number) {
  return useQuery({
    queryKey: ['topic', id, offset],
    queryFn: async ({ signal }) => fetchTopic(requireId(id), { offset }, signal),
    placeholderData: keepPreviousData,
  });
}
