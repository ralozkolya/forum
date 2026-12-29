const TIMEOUT_MS = 15_000;

interface Options {
  accept: string;
  // Names the site in the error message.
  site: string;
  signal?: AbortSignal;
}

export async function fetchText(url: string, { accept, site, signal }: Options): Promise<string> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: accept },
      // The cookie store is shared with WebView, and showing a poster needs no identity.
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${site} answered with status ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
