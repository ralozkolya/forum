import { facebookPluginUrl, parseFacebookVideo, type FacebookVideo } from '@/lib/facebookVideo';

const TIMEOUT_MS = 15_000;

export async function fetchFacebookVideo(
  videoUrl: string,
  signal?: AbortSignal,
): Promise<FacebookVideo> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await fetch(facebookPluginUrl(videoUrl), {
      headers: { Accept: 'text/html' },
      // The cookie store is shared with WebView, and showing a poster needs no identity.
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Facebook answered with status ${response.status}`);
    const video = parseFacebookVideo(await response.text());
    // Fails instead of caching a page without the video, such as a login or consent page.
    if (!video.aspectRatio && !video.posterUrl) throw new Error('No video on the Facebook page');
    return video;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
