import { load } from 'cheerio/slim';

import type { ForumPage, ForumSummary, TopicSummary } from '@/models/types';

import { TOPICS_PER_PAGE } from './constants';
import { parseSiteDate } from './dates';
import { unrecognisedPage } from './errorPage';
import { cleanText, parseCount, queryId, type Selection } from './html';
import { parseSessionMarker } from './member';
import { parseBreadcrumbs, parseForumRow, parsePager, parsePostingLink, parseUser } from './shared';

// From the links to its pages, because a member can choose how many posts a page holds.
export function parseLastPageOffset(titleCell: Selection): number {
  const last = titleCell.find('a[href*="showtopic="][href*="st="]').last();
  return queryId(last.attr('href'), 'st') ?? 0;
}

type Unread = Pick<TopicSummary, 'unread' | 'firstUnreadUrl'>;

const NOTHING_UNREAD: Unread = { unread: false, firstUnreadUrl: null };
const UNREAD_ICON = /\/f_(?:norm|hot|poll)\.gif/;

/** Only for a page that a member was served. */
export function parseUnread(titleCell: Selection, statusIcon: string): Unread {
  const link = titleCell.find('a[href*="view=getnewpost"]').first().attr('href') ?? null;
  // The icon of a closed topic does not tell, but the link does.
  return { unread: link !== null || UNREAD_ICON.test(statusIcon), firstUnreadUrl: link };
}

function parseTopicRow(anchor: Selection, isMember: boolean): TopicSummary | null {
  const id = queryId(anchor.attr('href'), 'showtopic');
  if (id === null) return null;
  const titleCell = anchor.closest('td');
  const cells = titleCell.closest('tr').children('td');
  const statusIcon = cells.eq(0).find('img').attr('src') ?? '';
  const pinIcon = cells.eq(1).find('img').attr('src') ?? '';
  return {
    id,
    title: cleanText(anchor.text()),
    description: cleanText(titleCell.children('span.desc').first().text()) || null,
    pinned: pinIcon.includes('f_pinned'),
    locked: statusIcon.includes('f_closed'),
    // A closed poll shows the lock as its status icon, so the title icon matters too.
    poll:
      statusIcon.includes('f_poll') || titleCell.find('img[src*="/icons/poll.gif"]').length > 0,
    movedToForumId: statusIcon.includes('f_moved') ? queryId(anchor.attr('href'), 'f') : null,
    starter: parseUser(cells.eq(3)),
    startedAt: parseSiteDate(anchor.attr('title')),
    replyCount: parseCount(cells.eq(4).text()),
    viewCount: parseCount(cells.eq(5).text()),
    lastPostAt: parseSiteDate(cells.eq(6).text()),
    lastPoster: parseUser(cells.eq(6)),
    lastPageOffset: parseLastPageOffset(titleCell),
    // A guest's polls have the icon of unread ones.
    ...(isMember ? parseUnread(titleCell, statusIcon) : NOTHING_UNREAD),
  };
}

export function parseForum(html: string, requestedOffset: number): ForumPage {
  const $ = load(html);
  const form = $('form[method="post"][action*="act=SF"]').first();
  const breadcrumbs = parseBreadcrumbs($);
  const self = breadcrumbs.filter((crumb) => crumb.kind === 'forum').pop();
  const forumId = queryId(form.attr('action'), 'f') ?? self?.id ?? null;
  if (!form.length || forumId === null) throw unrecognisedPage(html, 'topic list');

  const isMember = parseSessionMarker(html)?.kind === 'member';
  const topics = form
    .find('a[title^="This topic was started"]')
    .toArray()
    .map((anchor) => parseTopicRow($(anchor), isMember))
    .filter((topic): topic is TopicSummary => topic !== null);

  const subforums = $('div.tableborder tr')
    .toArray()
    .filter((row) => $(row).closest('form').length === 0)
    .map((row) => parseForumRow($, $(row)))
    .filter((forum): forum is ForumSummary => forum !== null);

  const pager = parsePager(html);
  const shown = /Showing\s+\d+\s+of\s+(\d+)\s+topics/.exec(form.text());
  const perPage = pager?.perPage ?? TOPICS_PER_PAGE;
  const totalItems = pager?.totalItems ?? (shown ? Number(shown[1]) : topics.length);
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));

  return {
    forum: { id: forumId, name: self?.name ?? cleanText(form.find('.maintitle').first().text()) },
    breadcrumbs,
    subforums,
    topics,
    pagination: {
      offset: requestedOffset,
      perPage,
      totalItems,
      currentPage:
        pager?.currentPage ?? Math.min(totalPages, Math.floor(requestedOffset / perPage) + 1),
      totalPages,
    },
    newTopicUrl: parsePostingLink(html, 'newTopic'),
    trackUrl: $(`a[href$="act=Track&f=${forumId}&type=forum"]`).attr('href') ?? null,
  };
}
