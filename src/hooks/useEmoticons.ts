import { useQuery } from '@tanstack/react-query';

import { fetchEmoticons } from '@/api/posting';
import { ONLY_WHEN_ASKED, POSTING_KEY } from '@/lib/queryClient';
import type { PostingForm } from '@/models/types';

/** All emoticons of the forum. Those of the form stand in for them until they are loaded. */
export function useEmoticons({
  emoticons,
  emoticonsUrl,
}: Pick<PostingForm, 'emoticons' | 'emoticonsUrl'>) {
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: [POSTING_KEY, 'emoticons'],
    queryFn: ({ signal }) => fetchEmoticons(emoticonsUrl, signal),
    ...ONLY_WHEN_ASKED,
  });
  return { emoticons: data ?? emoticons, error, isFetching, refetch: () => void refetch() };
}
