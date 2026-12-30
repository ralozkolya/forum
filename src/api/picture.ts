import { createStore } from '@/lib/store';
import { SITE_ORIGIN } from '@/parsers/url';

import { identityHeaders } from './client';
import { browserSession } from './session';

const TIMEOUT_MS = 20_000;
export const MAX_PICTURE_BYTES = 1024 * 1024;
/** In characters of the `data:` addresses, each of which takes a byte of memory. */
export const MAX_CACHE_LENGTH = 8 * 1024 * 1024;
/** How long a picture that could not be fetched is not asked for again. */
export const FAILURE_LASTS_MS = 60_000;

// No user info, port or backslash can follow the scheme, so nothing reads another host in it.
const FORUM_ADDRESS = /^https:\/\/(?:img\.)?forum\.ge\/[\x21-\x5b\x5d-\x7e]*$/;
// The second one holds the pictures and attachments that members put in their posts.
const PICTURE_ORIGINS = [SITE_ORIGIN, 'https://img.forum.ge'];
const PICTURE_PATH = /\.(?:gif|jpe?g|png|webp|bmp)$/i;

/** Whether it is a picture file of the forum's own hosts, the only ones the identity goes to. */
export function isForumPicture(address: string): boolean {
  if (!FORUM_ADDRESS.test(address)) return false;
  try {
    const { origin, pathname, search } = new URL(address);
    // Everything the forum does for a member hangs on the query, so a picture must not have one.
    return PICTURE_ORIGINS.includes(origin) && search === '' && PICTURE_PATH.test(pathname);
  } catch {
    return false;
  }
}

/** Goes up when every picture that failed deserves another attempt. */
export const pictureRound = createStore(0);

const cache = new Map<string, string>();
let cacheLength = 0;
const failures = new Map<string, number>();
const flights = new Map<string, Promise<string | null>>();

export const cachedPicture = (address: string): string | null => cache.get(address) ?? null;

function drop(address: string) {
  cacheLength -= cache.get(address)?.length ?? 0;
  cache.delete(address);
}

function keep(address: string, uri: string) {
  drop(address);
  cache.set(address, uri);
  cacheLength += uri.length;
  for (const oldest of cache.keys()) {
    if (cacheLength <= MAX_CACHE_LENGTH) break;
    drop(oldest);
  }
}

export const forgetPictureFailure = (address: string) => void failures.delete(address);

/** For a fetched picture that turned out not to be drawable. */
export function rejectPicture(address: string) {
  drop(address);
  failures.set(address, Date.now());
}

export function retryPictures() {
  failures.clear();
  // One under way may have been sent with the identity that has just been replaced.
  flights.clear();
  pictureRound.set(pictureRound.get() + 1);
}

browserSession.onVerified(retryPictures);

/**
 * The picture as a `data:` address, or null. For one that expo-image could not load: its requests
 * carry no cookies, so they do not get through the forum's browser check.
 */
export function recoverPicture(address: string): Promise<string | null> {
  if (!isForumPicture(address)) return Promise.resolve(null);
  const cached = cachedPicture(address);
  if (cached) return Promise.resolve(cached);
  const underWay = flights.get(address);
  if (underWay) return underWay;
  const failedAt = failures.get(address);
  if (failedAt !== undefined && Date.now() - failedAt < FAILURE_LASTS_MS) {
    return Promise.resolve(null);
  }

  const flight = download(address)
    .catch(() => null)
    .then((uri) => {
      const isCurrent = flights.get(address) === flight;
      if (isCurrent) flights.delete(address);
      if (uri) keep(address, uri);
      else if (isCurrent) failures.set(address, Date.now());
      return uri;
    });
  flights.set(address, flight);
  return flight;
}

async function download(address: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(address, {
      headers: { Accept: 'image/*', ...(await identityHeaders()) },
      redirect: 'error',
      signal: controller.signal,
    });
    const isPicture = response.ok && /^image\//i.test(response.headers.get('content-type') ?? '');
    if (!isPicture || Number(response.headers.get('content-length')) > MAX_PICTURE_BYTES) {
      controller.abort();
      return null;
    }
    const blob = await response.blob();
    return blob.size > 0 && blob.size <= MAX_PICTURE_BYTES ? await dataUri(blob) : null;
  } finally {
    clearTimeout(timer);
  }
}

const dataUri = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the picture'));
    reader.readAsDataURL(blob);
  });
