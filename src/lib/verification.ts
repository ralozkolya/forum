import { homeUrl } from '@/api';
import { isValidUserAgent } from '@/api/session';

import { isAllowedUrl } from './navigation';

const MAX_MESSAGE_LENGTH = 4096;
const MAX_HREF_LENGTH = 2048;
const MAX_TITLE_LENGTH = 200;

export function isForumUrl(url: string): boolean {
  return /^https:\/\/(?:www\.)?forum\.ge(?:[/?#]|$)/i.test(url);
}

export function canVisit(url: string): boolean {
  return isForumUrl(url) && isAllowedUrl(url);
}

export function verificationUrl(requested: unknown): string {
  return typeof requested === 'string' && canVisit(requested) ? requested : homeUrl();
}

export const PAGE_REPORT_SCRIPT = `
try {
  window.ReactNativeWebView.postMessage(JSON.stringify({
    href: String(location.href).slice(0, ${MAX_HREF_LENGTH}),
    title: String(document.title).slice(0, ${MAX_TITLE_LENGTH}),
    userAgent: String(navigator.userAgent),
    challenge: /^\\s*Just a moment/i.test(document.title) ||
      document.querySelector('script[src*="/cdn-cgi/challenge-platform/"]') !== null,
    forum: document.querySelector('#ipbwrapper, #navstrip, #userlinks') !== null
  }));
} catch (error) {}
true;
`;

export type PageReport =
  | { kind: 'forum'; userAgent: string }
  | { kind: 'challenge' }
  | { kind: 'other' }
  | { kind: 'ignored' };

const IGNORED: PageReport = { kind: 'ignored' };

// The message comes from a web page, so nothing in it is trusted.
export function classifyPage(data: unknown, sourceUrl: unknown): PageReport {
  if (typeof data !== 'string' || data.length > MAX_MESSAGE_LENGTH) return IGNORED;
  if (typeof sourceUrl !== 'string' || !isForumUrl(sourceUrl)) return IGNORED;

  let report: unknown;
  try {
    report = JSON.parse(data);
  } catch {
    return IGNORED;
  }
  if (typeof report !== 'object' || report === null) return IGNORED;

  const { href, title, userAgent, challenge, forum } = report as Record<string, unknown>;
  if (typeof href !== 'string' || href.length > MAX_HREF_LENGTH || !isForumUrl(href)) return IGNORED;
  if (typeof title !== 'string' || title.length > MAX_TITLE_LENGTH) return IGNORED;
  if (typeof challenge !== 'boolean' || typeof forum !== 'boolean') return IGNORED;
  if (!isValidUserAgent(userAgent)) return IGNORED;

  if (/^\s*Just a moment/i.test(title)) return { kind: 'challenge' };
  // Cloudflare also adds its script to ordinary forum pages, so forum markup outweighs it.
  if (forum) return { kind: 'forum', userAgent };
  return { kind: challenge ? 'challenge' : 'other' };
}
