import type { Breadcrumb, ForumRef, ForumSummary, UserRef } from '@/models/types';

import { REDIRECT_FORUMS } from './constants';
import { parseSiteDate } from './dates';
import {
  cleanText,
  decodeEntities,
  htmlToText,
  parseCount,
  queryId,
  type Dom,
  type Selection,
} from './html';
import { secureUrl } from './url';

export function parseUser(scope: Selection): UserRef | null {
  const link = scope.find('a[href*="showuser="]').first();
  if (link.length) {
    return { id: queryId(link.attr('href'), 'showuser'), name: cleanText(link.text()) };
  }
  const name = cleanText(scope.text()).replace(/^.*\bby:\s*/, '');
  return name ? { id: null, name } : null;
}

export function parseAvatarUrl(src: string | undefined): string | null {
  const url = secureUrl(src);
  return url && !/\/avatars\/noavatar\./.test(url) ? url : null;
}

export function parseBreadcrumbs($: Dom): Breadcrumb[] {
  return $('#navstrip a')
    .toArray()
    .map((element): Breadcrumb => {
      const href = $(element).attr('href');
      const name = cleanText($(element).text());
      const forumId = queryId(href, 'showforum');
      if (forumId !== null) return { kind: 'forum', id: forumId, name };
      const categoryId = queryId(href, 'c');
      if (categoryId !== null) return { kind: 'category', id: categoryId, name };
      return { kind: 'home', id: null, name };
    });
}

// Subforum links sit inside the free-text description: "text<br>label: <a>, <a> და <a>".
function parseDescription(html: string): string | null {
  const firstLink = html.search(/<a\b[^>]*showforum=/i);
  if (firstLink < 0) return htmlToText(html) || null;
  return (
    htmlToText(html.slice(0, firstLink))
      .replace(/(?:^|\s)\S+\s*:$/, '')
      .replace(/(?:^|\s)და$/, '')
      .replace(/[\s,]+$/, '') || null
  );
}

export function parseForumRow($: Dom, row: Selection): ForumSummary | null {
  const cells = row.children('td');
  if (cells.length < 5) return null;
  const main = cells.eq(1);
  const link = main.find('b > a[href*="showforum="]').first();
  const id = queryId(link.attr('href'), 'showforum');
  if (id === null) return null;

  const desc = main.find('span.desc').first();
  const subforums = new Map<number, ForumRef>();
  desc.find('a[href*="showforum="]').each((_, element) => {
    const subId = queryId($(element).attr('href'), 'showforum');
    if (subId !== null && !subforums.has(subId)) {
      subforums.set(subId, { id: subId, name: cleanText($(element).text()) });
    }
  });

  const last = cells.eq(4);
  const topicLink = last.find('a[href*="showtopic="]').last();
  const topicId = queryId(topicLink.attr('href'), 'showtopic');
  const lastText = cleanText(last.text());
  const redirectCategory = REDIRECT_FORUMS[id];
  const isRedirect = redirectCategory !== undefined || /Redirected Hits/i.test(lastText);

  return {
    id,
    name: cleanText(link.text()),
    description: parseDescription(desc.html() ?? ''),
    topicCount: parseCount(cells.eq(2).text()),
    postCount: parseCount(cells.eq(3).text()),
    subforums: [...subforums.values()],
    lastPost:
      topicId === null
        ? null
        : {
            topicId,
            topicTitle: cleanText(topicLink.text()) || null,
            author: /\bby:/.test(lastText) ? parseUser(last) : null,
            date: parseSiteDate(lastText),
          },
    redirect: !isRedirect
      ? null
      : redirectCategory !== undefined
        ? { kind: 'category', id: redirectCategory }
        : { kind: 'external', url: null },
  };
}

export interface Pager {
  totalItems: number;
  perPage: number;
  currentPage: number | null;
}

export function parsePager(html: string): Pager | null {
  const jump = /multi_page_jump\('[^']*',\s*(\d+),\s*(\d+)\)/.exec(html);
  if (!jump || Number(jump[2]) === 0) return null;
  const rest = html.slice(jump.index);
  const current = /<b>\[(\d+)\]<\/b>/.exec(rest.slice(0, rest.search(/<\/(?:td|div)>/)));
  return {
    totalItems: Number(jump[1]),
    perPage: Number(jump[2]),
    currentPage: current ? Number(current[1]) : null,
  };
}

/** The first link to a form for a private message to a member. */
export function parseMessageLink(html: string): string | null {
  const link = /<a href=(['"])([^'"]*[?&;]act=Msg&(?:amp;)?CODE=0?4&(?:amp;)?MID=\d+)\1/.exec(
    html,
  );
  return link && decodeEntities(link[2]);
}

const POSTING_CODES = { newTopic: '00', reply: '02', quote: '06', edit: '08' };

/** The first link to one of the forum's posting forms. */
export function parsePostingLink(html: string, kind: keyof typeof POSTING_CODES): string | null {
  const link = new RegExp(
    `<a href=(['"])([^'"]*[?&;]act=Post&(?:amp;)?CODE=${POSTING_CODES[kind]}&[^'"]*)\\1`,
  ).exec(html);
  return link && decodeEntities(link[2]);
}
