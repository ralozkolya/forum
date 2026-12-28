import { useQuery } from '@tanstack/react-query';

import { fetchCategory } from '@/api';

import { requireId } from './requireId';

export function useCategory(id: number) {
  return useQuery({
    queryKey: ['category', id],
    queryFn: async ({ signal }) => fetchCategory(requireId(id), signal),
  });
}
