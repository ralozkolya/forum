import { useQuery } from '@tanstack/react-query';

import { fetchProfile } from '@/api';

import { requireId } from './requireId';

export function useProfile(id: number) {
  return useQuery({
    queryKey: ['profile', id],
    queryFn: async ({ signal }) => fetchProfile(requireId(id), signal),
  });
}
