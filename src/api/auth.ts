import { ForumError } from '@/models/types';
import { detectErrorPage } from '@/parsers/errorPage';
import {
  parseLoginForm,
  parseLogoutForm,
  parseSessionMarker,
  type LoginForm,
} from '@/parsers/member';

import { fetchPage } from './client';
import { clearCookies } from './cookies';
import { memberSession } from './memberSession';
import { browserSession } from './session';
import { homeUrl } from './urls';

export const LOGIN_URL = 'https://forum.ge/?act=Login&CODE=00';
export const REGISTER_URL = 'https://forum.ge/?act=Reg&CODE=00';
export const FORGOT_PASSWORD_URL = 'https://forum.ge/?act=Reg&CODE=10';

export interface Credentials {
  username: string;
  password: string;
}

export type Unfinished =
  | { kind: 'blocked'; url: string; afterVerification: boolean }
  | { kind: 'failed' };
export type SignInResult = { kind: 'signedIn' } | { kind: 'wrongCredentials' } | Unfinished;
export type SignOutResult = { kind: 'signedOut' } | { kind: 'failed' };

const END_SESSION_TIMEOUT_MS = 8_000;

const FAILED = { kind: 'failed' } as const;
const WRONG_CREDENTIALS = { kind: 'wrongCredentials' } as const;

const OWN_FIELDS = new Set(['UserName', 'PassWord', 'CookieDate']);
// IPB 1.3's English texts, in case the forum answers with its error page and not the form.
const WRONG_CREDENTIALS_MESSAGE =
  /password (?:was|is|you entered (?:was|is)) (?:wrong|incorrect)|could not find a member/i;

/** The address if it is a page of https://forum.ge, the only origin credentials may go to. */
export function forumAddress(raw: string): string | null {
  const value = raw.trim();
  const url = /^(?:\/(?!\/)|\?|index\.php)/i.test(value)
    ? `https://forum.ge/${value.replace(/^\//, '')}`
    : value;
  return /^https:\/\/forum\.ge\/(?:index\.php)?\?[\x21-\x5b\x5d-\x7e]*$/.test(url) ? url : null;
}

// Percent-encoded UTF-8, as a browser sends a form of a UTF-8 page.
const encode = (text: string) => encodeURIComponent(text).replace(/%20/g, '+');

export const encodeForm = (fields: [name: string, value: string][]) =>
  fields.map(([name, value]) => `${encode(name)}=${encode(value)}`).join('&');

export function loginBody(form: LoginForm, { username, password }: Credentials): string {
  return encodeForm([
    ...form.hidden.filter(([name]) => !OWN_FIELDS.has(name)),
    ['UserName', username],
    ['PassWord', password],
    // "Remember me".
    ['CookieDate', '1'],
  ]);
}

// The forum may confirm with a redirect, which fetchPage refuses to follow but whose cookies are
// kept. What became of the session is then read from another page.
export async function fetchAnswer(
  url: string,
  signal: AbortSignal | undefined,
  body?: string,
): Promise<string | null> {
  try {
    return await fetchPage(url, signal, body);
  } catch (error) {
    if (error instanceof ForumError && error.kind === 'http') return null;
    throw error;
  }
}

const markerOf = (html: string | null) => (html === null ? null : parseSessionMarker(html));

function isRefusal(answer: string): boolean {
  const errorPage = detectErrorPage(answer);
  return errorPage
    ? WRONG_CREDENTIALS_MESSAGE.test(errorPage.message)
    : parseLoginForm(answer) !== null;
}

export function unfinished(error: unknown, url: string): Unfinished {
  return error instanceof ForumError && error.kind === 'blocked'
    ? { kind: 'blocked', url, afterVerification: error.afterVerification }
    : FAILED;
}

export function signIn(credentials: Credentials, signal?: AbortSignal): Promise<SignInResult> {
  return memberSession.transition(async () => {
    try {
      const form = parseLoginForm(await fetchPage(LOGIN_URL, signal));
      const action = form && forumAddress(form.action);
      if (!form || !action) return FAILED;

      const answer = await fetchAnswer(action, signal, loginBody(form, credentials));
      let marker = markerOf(answer);
      if (marker?.kind !== 'member') {
        if (answer !== null && isRefusal(answer)) return WRONG_CREDENTIALS;
        if (answer !== null && detectErrorPage(answer)) return FAILED;
        marker = markerOf(await fetchPage(homeUrl(), signal));
      }
      if (marker?.kind !== 'member') return FAILED;
      await memberSession.set(marker.member ?? { id: null, name: credentials.username });
      return { kind: 'signedIn' };
    } catch (error) {
      return unfinished(error, LOGIN_URL);
    }
  });
}

/** Whether the forum confirmed that its cookies are now a guest's. */
async function endSession(limitMs: number): Promise<boolean> {
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(), limitMs);
  try {
    const before = markerOf(await fetchPage(homeUrl(), signal));
    if (before?.kind !== 'member') return before?.kind === 'guest';
    const url = forumAddress(before.logoutHref);
    if (!url) return false;
    let answer = await fetchAnswer(url, signal);
    const form = answer === null ? null : parseLogoutForm(answer);
    if (form) {
      const action = forumAddress(form.action);
      if (!action) return false;
      answer = await fetchAnswer(action, signal, encodeForm(form.fields));
    }
    return (
      markerOf(answer)?.kind === 'guest' ||
      markerOf(await fetchPage(homeUrl(), signal))?.kind === 'guest'
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Gives the forum up to the limit to end the session, then leaves it by clearing the cookies. */
export function signOut(limitMs = END_SESSION_TIMEOUT_MS): Promise<SignOutResult> {
  return memberSession.transition(async () => {
    const ended = await endSession(limitMs);
    // Not earlier: the requests to the forum needed them.
    const cleared = await clearCookies();
    if (!ended && !cleared) return FAILED;
    // The browser check's clearance was one of the cookies.
    if (cleared) await browserSession.clear();
    await memberSession.set(null);
    return { kind: 'signedOut' };
  });
}
