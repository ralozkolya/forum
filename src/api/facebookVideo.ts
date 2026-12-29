import { facebookPluginUrl, parseFacebookVideo } from '@/lib/facebookVideo';
import type { VideoMetadata } from '@/models/types';

import { fetchText } from './fetchText';

export async function fetchFacebookVideo(
  videoUrl: string,
  signal?: AbortSignal,
): Promise<VideoMetadata> {
  const html = await fetchText(facebookPluginUrl(videoUrl), {
    accept: 'text/html',
    site: 'Facebook',
    signal,
  });
  const video = parseFacebookVideo(html);
  // Fails instead of caching a page without the video, such as a login or consent page.
  if (!video.aspectRatio && !video.posterUrl) throw new Error('No video on the Facebook page');
  return video;
}
