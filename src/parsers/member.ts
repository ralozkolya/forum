import { load } from 'cheerio/slim';

import type { Member } from '@/models/types';

import { siteUtcOffset } from './dates';
import { cleanText, queryId, type Dom, type Selection } from './html';

export type SessionMarker =
  | { kind: 'guest' }
  // The member is null when the page shows a session but not whose it is.
  | { kind: 'member'; member: Member | null; logoutHref: string };

type Fields = [name: string, value: string][];

export interface LoginForm {
  action: string;
  hidden: Fields;
}

export interface LogoutForm {
  action: string;
  fields: Fields;
}

const USER_BAR = /<[a-z]+\b[^>]*\bid=["']userlinks["']/i;
const AFTER_USER_BAR = /<[a-z]+\b[^>]*\bid=["']navstrip["']/i;
const MAX_USER_BAR_LENGTH = 20_000;
// Only the home page has it, above the first heading. Titles and posts come after that.
const CURRENT_TIME = /ახლა არის:\s*([^<]*)</;
const FIRST_HEADING = /class=["']maintitle["']/;

const LOGIN_FORM_LINK = { act: 'Login', CODE: '00' };
const LOGOUT_LINK = { act: 'Login', CODE: '03' };
const INBOX_LINK = { act: 'Msg', CODE: '01' };

function linksTo(href: string | undefined, query: Record<string, string>): boolean {
  return Object.entries(query).every(([key, value]) =>
    new RegExp(`[?&;]${key}=${value}(?=[&#]|$)`, 'i').test(href ?? ''),
  );
}

const profileId = (href: string | undefined) =>
  queryId(href, 'showuser') ?? (linksTo(href, { act: 'Profile' }) ? queryId(href, 'MID') : null);

function userBarLinks(html: string) {
  const start = html.search(USER_BAR);
  if (start < 0) return [];
  // Member-written text further down could contain the same links.
  const bar = html.slice(start, start + MAX_USER_BAR_LENGTH);
  const end = bar.search(AFTER_USER_BAR);
  const $ = load(end < 0 ? bar : bar.slice(0, end), null, false);
  return $('#userlinks a[href]')
    .toArray()
    .map((element) => ({ href: $(element).attr('href') ?? '', text: cleanText($(element).text()) }));
}

/** How many new messages the page says there are, or null when it does not say. */
export function parseNewMessageCount(html: string): number | null {
  const link = userBarLinks(html).find(({ href }) => linksTo(href, INBOX_LINK));
  const count = /^\d+/.exec(link?.text ?? '');
  return count && Number(count[0]);
}

/** Whose session a page was served to, or null for a page that does not say (error pages). */
export function parseSessionMarker(html: string): SessionMarker | null {
  const links = userBarLinks(html);
  const logout = links.find(({ href }) => linksTo(href, LOGOUT_LINK));
  if (!logout) return links.some(({ href }) => linksTo(href, LOGIN_FORM_LINK)) ? { kind: 'guest' } : null;
  const profile = links.find(({ href, text }) => text && profileId(href) !== null);
  return {
    kind: 'member',
    member: profile
      ? {
          id: profileId(profile.href),
          name: profile.text,
          utcOffset: siteUtcOffset(CURRENT_TIME.exec(html.split(FIRST_HEADING, 1)[0])?.[1], Date.now()),
        }
      : null,
    logoutHref: logout.href,
  };
}

const fieldsOf = ($: Dom, inputs: Selection): Fields =>
  inputs
    .toArray()
    .map((element) => [$(element).attr('name') ?? '', $(element).attr('value') ?? '']);

// By name: the home page and error pages also have a short login form for guests.
export function parseLoginForm(html: string): LoginForm | null {
  const $ = load(html);
  const form = $('form[name="LOGIN"][method="post" i]')
    .filter((_, element) => {
      const fields = $(element);
      return fields.find('[name="UserName"]').length > 0 && fields.find('[name="PassWord"]').length > 0;
    })
    .first();
  const action = form.attr('action');
  if (!action) return null;
  return { action, hidden: fieldsOf($, form.find('input[type="hidden"][name]')) };
}

/** The logout link only leads to this form, next to another one for staying signed in. */
export function parseLogoutForm(html: string): LogoutForm | null {
  const $ = load(html);
  const form = $('form[method="post" i]')
    .filter((_, element) => linksTo($(element).attr('action'), LOGOUT_LINK))
    .first();
  const action = form.attr('action');
  return action ? { action, fields: fieldsOf($, form.find('input[name]')) } : null;
}
