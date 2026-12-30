import { ForumError } from '@/models/types';

import { browserSession } from './session';

const TIMEOUT_MS = 20_000;
// A file takes long to send over a slow mobile network.
const UPLOAD_TIMEOUT_MS = 90_000;

function queryOf(url: string): Map<string, string> {
  const query = /\?([^#]*)/.exec(url)?.[1] ?? '';
  return new Map(
    query
      .split('&')
      .filter(Boolean)
      .map((pair) => {
        const eq = pair.indexOf('=');
        return eq < 0 ? [pair, ''] : [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
}

// Tolerates only an added session id: any other difference means a different page was served.
export function isSamePage(requested: string, actual: string): boolean {
  if (!/^https:\/\/(?:www\.)?forum\.ge(?:\/(?:index\.php)?)?(?:[?#]|$)/i.test(actual)) return false;
  const expected = queryOf(requested);
  const received = queryOf(actual);
  expected.delete('s');
  received.delete('s');
  return (
    expected.size === received.size &&
    [...expected].every(([key, value]) => received.get(key) === value)
  );
}

export function isRedirectFailure(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : null;
  return /redirect/i.test(`${String(error)} ${String(cause ?? '')}`);
}

const CHALLENGE_PAGE = /<title>\s*Just a moment|\/cdn-cgi\/challenge-platform\//i;

async function isBrowserCheck(response: Response): Promise<boolean> {
  if (response.headers.get('cf-mitigated') === 'challenge') return true;
  if (response.status !== 403 && response.status !== 503) return false;
  return CHALLENGE_PAGE.test(await response.text());
}

interface PageRequest {
  /** Form-encoded when it is a string. */
  body?: string | FormData;
  credentials?: RequestCredentials;
  /** Answers with the address the page redirects to, without going there, and does not refuse it. */
  readRedirect?: boolean;
}

export interface PageAnswer {
  /** Null when the page does not redirect. */
  redirect: string | null;
  html: string;
}

/** Sends a POST when given a form-encoded body. No error thrown here contains the body. */
export const fetchPage = (url: string, signal?: AbortSignal, body?: string): Promise<string> =>
  requestPage(url, signal, { body });

/** Sends a form once. The answer may be a redirect, which is not followed. */
export const sendForm = (url: string, body: string | FormData): Promise<PageAnswer> =>
  request(url, undefined, { body, readRedirect: true });

/** The page as a guest sees it. The session's cookies are neither sent nor changed. */
export const fetchPageAsGuest = (url: string, signal?: AbortSignal): Promise<string> =>
  requestPage(url, signal, { credentials: 'omit' });

/** A page that may be a redirect, which is not followed. */
export const fetchUnfollowed = (url: string, signal?: AbortSignal): Promise<PageAnswer> =>
  request(url, signal, { readRedirect: true });

/** Where a page redirects to, without going there, or null when it does not redirect. */
export const fetchRedirect = async (url: string, signal?: AbortSignal): Promise<string | null> =>
  (await fetchUnfollowed(url, signal)).redirect;

const requestPage = async (url: string, signal: AbortSignal | undefined, page: PageRequest) =>
  (await request(url, signal, page)).html;

/** Makes a request pass for one of the browser in which the browser check was passed. */
export async function identityHeaders(): Promise<Record<string, string>> {
  // Cloudflare rejects the clearance cookie when it arrives with another User-Agent.
  await browserSession.hydrate();
  const userAgent = browserSession.userAgent();
  return {
    'Accept-Language': 'ka,en;q=0.8',
    ...(userAgent ? { 'User-Agent': userAgent } : {}),
  };
}

async function request(
  url: string,
  signal: AbortSignal | undefined,
  { body, credentials, readRedirect }: PageRequest,
): Promise<PageAnswer> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    abort();
  }, body instanceof FormData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);

  try {
    const identity = await identityHeaders();
    const recentlyVerified = browserSession.isRecentlyVerified();
    const response = await fetch(url, {
      ...(body === undefined ? {} : { method: 'POST', body }),
      ...(credentials ? { credentials } : {}),
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        ...identity,
        // For a FormData fetch adds its own, with the boundary.
        ...(typeof body === 'string'
          ? { 'Content-Type': 'application/x-www-form-urlencoded' }
          : {}),
      },
      // The site redirects some requests to pages robots.txt disallows, so never follow.
      redirect: readRedirect ? 'manual' : 'error',
      signal: controller.signal,
    });
    if (await isBrowserCheck(response)) {
      throw new ForumError(
        'blocked',
        'The forum asked for a browser check',
        url,
        recentlyVerified,
      );
    }
    if (readRedirect && response.status >= 300 && response.status < 400) {
      return { redirect: response.headers.get('location') || null, html: '' };
    }
    if (!response.ok) {
      throw new ForumError('http', `The forum answered with status ${response.status}`, url);
    }
    if (response.url && !isSamePage(url, response.url)) {
      throw new ForumError('http', 'The forum redirected to a different page', url);
    }
    return { redirect: null, html: await response.text() };
  } catch (error) {
    // A caller's own cancellation is not a failure to report.
    if (error instanceof ForumError || signal?.aborted) throw error;
    if (timedOut) throw new ForumError('network', 'The forum took too long to answer', url);
    if (isRedirectFailure(error)) {
      throw new ForumError('http', 'The forum redirected to a different page', url);
    }
    throw new ForumError('network', 'Could not reach the forum', url);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
