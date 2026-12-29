import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchFacebookVideo } from '@/api/facebookVideo';
import type { EmbedProvider } from '@/models/types';

// Poster addresses are signed and expire.
const POSTER_LIFETIME_MS = 60 * 60_000;

// Only Facebook has to be asked; YouTube posters have a fixed address.
export function useVideoMetadata(provider: EmbedProvider, url: string) {
  return useQuery({
    queryKey: ['video-metadata', provider, url],
    queryFn:
      provider === 'facebook' ? ({ signal }) => fetchFacebookVideo(url, signal) : skipToken,
    staleTime: POSTER_LIFETIME_MS,
    // The shape never expires; keeping it stops the list from jumping when a card returns.
    gcTime: Infinity,
  });
}
