import { useQuery } from '@tanstack/react-query';

import { fetchFacebookVideo } from '@/api/facebookVideo';

// Poster addresses are signed and expire.
const POSTER_LIFETIME_MS = 60 * 60_000;

export function useFacebookVideo(videoUrl: string, enabled: boolean) {
  return useQuery({
    queryKey: ['facebook-video', videoUrl],
    queryFn: ({ signal }) => fetchFacebookVideo(videoUrl, signal),
    enabled,
    staleTime: POSTER_LIFETIME_MS,
    // The shape never expires; keeping it stops the list from jumping when a card returns.
    gcTime: Infinity,
  });
}
