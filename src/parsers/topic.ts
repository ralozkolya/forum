import { load } from 'cheerio/slim';

import type { Poll, PollOption, Post, PostAuthor, TopicInfo, TopicPage } from '@/models/types';

import { parsePostBody } from './body';
import { POSTS_PER_PAGE } from './constants';
import { parseSiteDate } from './dates';
import { unrecognisedPage } from './errorPage';
import { cleanText, decodeEntities, htmlToText, parseCount, queryId } from './html';
import { parseBreadcrumbs, parsePager } from './shared';
import { secureUrl } from './url';

function parsePoll(top: string): Poll | null {
  const form = /<form action="[^"]*act=Poll[^"]*"[^>]*>([\s\S]*?)<\/form>/.exec(top);
  if (!form) return null;
  const $ = load(form[1], null, false);
  const options = $('tr')
    .toArray()
    .map((row) => $(row).children('td'))
    .filter((cells) => cells.length === 3)
    .map((cells): PollOption => {
      const percent = /\[\s*(\d+(?:\.\d+)?)\s*%/.exec(cells.eq(2).text());
      return {
        text: cleanText(cells.eq(0).text()),
        votes: parseCount(cells.eq(1).find('b').text()) ?? 0,
        percent: percent ? Number(percent[1]) : null,
      };
    });
  if (options.length === 0) return null;
  const total = /Total Votes:\s*(\d+)/i.exec($.root().text());
  return {
    question: cleanText($('td[colspan="3"] b').first().text()),
    options,
    totalVotes: total ? Number(total[1]) : null,
  };
}

function parseTopicInfo(top: string): TopicInfo | null {
  const form = top.slice(Math.max(0, top.search(/<form name='MDEL'/)));
  const id = /name='t' value='(\d+)'/.exec(form);
  const title = /<div class='maintitle'>(?:(?!<\/div>)[\s\S])*?<b>([\s\S]*?)<\/b>([\s\S]*?)<\/div>/.exec(top);
  if (!id || !title) return null;
  const forumId = /name='f' value='(\d+)'/.exec(form);
  return {
    id: Number(id[1]),
    title: htmlToText(title[1]),
    description: htmlToText(title[2]).replace(/^,\s*/, '') || null,
    forumId: forumId ? Number(forumId[1]) : null,
  };
}

const LABELS = { group: 'ჯგუფი:', posts: 'წერილები:', joined: 'რეგისტრ.:' };

function parseAuthor(header: string): PostAuthor {
  const $ = load(header, null, false);
  const cell = $('td.w3-hide-small').first();
  const details = (cell.find('.postdetails').html() ?? '').split(/<br\s*\/?>/i).map(htmlToText);
  const field = (label: string) =>
    details.find((line) => line.startsWith(label))?.slice(label.length).trim() || null;
  const avatar = secureUrl(cell.find('img[src*="/avatars/"]').first().attr('src'));
  const title = details[0] ?? '';
  return {
    id: queryId($('a[href*="showuser="]').last().attr('href'), 'showuser'),
    name: cleanText(cell.find('.normalname, .unreg').first().text()),
    title: title && !Object.values(LABELS).some((label) => title.startsWith(label)) ? title : null,
    group: field(LABELS.group),
    avatarUrl: avatar && !/\/avatars\/noavatar\./.test(avatar) ? avatar : null,
    postCount: parseCount(field(LABELS.posts) ?? ''),
    joined: field(LABELS.joined),
  };
}

function parsePost(id: number, chunk: string, number: number): Post {
  const marker = /<!-- THE POST \d+ -->/.exec(chunk);
  const header = marker ? chunk.slice(0, marker.index) : chunk;
  const bodyStart = marker ? marker.index + marker[0].length : chunk.length;
  const bodyEnd = chunk.indexOf('<!-- THE POST -->', bodyStart);
  const permalink = header.lastIndexOf('link_to_post(');
  return {
    id,
    number,
    date: permalink < 0 ? null : parseSiteDate(decodeEntities(header.slice(permalink))),
    author: parseAuthor(header),
    ...parsePostBody(chunk.slice(bodyStart, bodyEnd < 0 ? undefined : bodyEnd)),
  };
}

export function parseTopic(html: string, requestedOffset: number): TopicPage {
  // [top, id, chunk, id, chunk, ...]
  const parts = html.split(/<!--Begin Msg Number (\d+)-->/);
  const top = parts[0];
  const topic = parseTopicInfo(top);
  if (parts.length < 3 || !topic) throw unrecognisedPage(html, 'topic');

  const posts: Post[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    posts.push(parsePost(Number(parts[i]), parts[i + 1], requestedOffset + posts.length + 1));
  }

  const breadcrumbs = parseBreadcrumbs(load(top));
  const pager = parsePager(top);
  const perPage = pager?.perPage ?? POSTS_PER_PAGE;
  const totalItems = pager?.totalItems ?? requestedOffset + posts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  return {
    topic: {
      ...topic,
      forumId: topic.forumId ?? breadcrumbs.filter((crumb) => crumb.kind === 'forum').pop()?.id ?? null,
    },
    breadcrumbs,
    poll: parsePoll(top),
    posts,
    pagination: {
      offset: requestedOffset,
      perPage,
      totalItems,
      currentPage:
        pager?.currentPage ?? Math.min(totalPages, Math.floor(requestedOffset / perPage) + 1),
      totalPages,
    },
  };
}
