import { load } from 'cheerio/slim';

import type {
  FormField,
  Poll,
  PollOption,
  Post,
  PostAuthor,
  TopicInfo,
  TopicPage,
  VoteForm,
} from '@/models/types';

import { parsePostBody } from './body';
import { POSTS_PER_PAGE } from './constants';
import { parseSiteDate } from './dates';
import { unrecognisedPage } from './errorPage';
import { cleanText, decodeEntities, htmlToText, parseCount, queryId, type Dom } from './html';
import {
  parseAvatarUrl,
  parseBreadcrumbs,
  parseMessageLink,
  parsePager,
  parsePostingLink,
} from './shared';

const CHOICE = 'input[type="radio"][name="poll_vote"]';

function parseVoteForm($: Dom, action: string, options: PollOption[]): VoteForm | null {
  const button = (name: string): FormField | null => {
    const input = $(`input[type="submit"][name="${name}"]`).first();
    return input.length > 0 ? [name, input.attr('value') ?? ''] : null;
  };
  const vote = button('submit');
  if (!vote || options.some(({ value }) => value === null)) return null;
  const hidden = $('input[type="hidden"][name]')
    .toArray()
    .map((element): FormField => [$(element).attr('name') ?? '', $(element).attr('value') ?? ''])
    // Only what the user pressed may decide between voting and giving the vote up.
    .filter(([name]) => !['poll_vote', 'nullvote', 'submit'].includes(name));
  return { action: decodeEntities(action), hidden, vote, nullVote: button('nullvote') };
}

function parsePoll(top: string): Poll | null {
  const form = /<form action="([^"]*act=Poll[^"]*)"[^>]*>([\s\S]*?)<\/form>/.exec(top);
  if (!form) return null;
  const $ = load(form[2], null, false);
  const options = $('tr')
    .toArray()
    .map((row) => $(row).children('td'))
    // A member who has not voted gets the choices only, in one cell each.
    .filter((cells) => cells.length === 3 || cells.find(CHOICE).length > 0)
    .map((cells): PollOption => {
      if (cells.length < 3) {
        const value = parseCount(cells.find(CHOICE).attr('value') ?? '');
        return { text: cleanText(cells.text()), votes: null, percent: null, value };
      }
      const percent = /\[\s*(\d+(?:\.\d+)?)\s*%/.exec(cells.eq(2).text());
      return {
        text: cleanText(cells.eq(0).text()),
        votes: parseCount(cells.eq(1).find('b').text()) ?? 0,
        percent: percent ? Number(percent[1]) : null,
        value: null,
      };
    });
  if (options.length === 0) return null;
  const total = /Total Votes:\s*(\d+)/i.exec($.root().text());
  return {
    question: cleanText($('td[colspan="3"] b').first().text()),
    options,
    totalVotes: total ? Number(total[1]) : null,
    voteForm: parseVoteForm($, form[1], options),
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
  const title = details[0] ?? '';
  return {
    id: queryId($('a[href*="showuser="]').last().attr('href'), 'showuser'),
    name: cleanText(cell.find('.normalname, .unreg').first().text()),
    title: title && !Object.values(LABELS).some((label) => title.startsWith(label)) ? title : null,
    group: field(LABELS.group),
    avatarUrl: parseAvatarUrl(cell.find('img[src*="/avatars/"]').first().attr('src')),
    postCount: parseCount(field(LABELS.posts) ?? ''),
    joined: field(LABELS.joined),
  };
}

// The page has the posts of ignored members too, and hides them with a script like
// $(".12").hide(); $(".h12").show(); in which 12 is the member.
const HIDDEN_MEMBER = /\$\("\.(\d+)"\)\.hide\(\);\s*\$\("\.h\1"\)\.show\(\)/g;

const parseIgnoredIds = (top: string): Set<number> =>
  new Set([...top.matchAll(HIDDEN_MEMBER)].map((match) => Number(match[1])));

function parseActionUrl(footer: string, act: string): string | null {
  const link = new RegExp(`<a href=(['"])([^'"]*[?&;]act=${act}[&;][^'"]*)\\1`).exec(footer);
  return link && decodeEntities(link[2]);
}

function parsePost(
  id: number,
  chunk: string,
  number: number,
  ignoredIds: Set<number>,
  canReply: boolean,
): Post {
  const marker = /<!-- THE POST \d+ -->/.exec(chunk);
  const header = marker ? chunk.slice(0, marker.index) : chunk;
  const bodyStart = marker ? marker.index + marker[0].length : chunk.length;
  const bodyEnd = chunk.indexOf('<!-- THE POST -->', bodyStart);
  const permalink = header.lastIndexOf('link_to_post(');
  const author = parseAuthor(header);
  // Below the text, where nothing is written by members.
  const footer = bodyEnd < 0 ? '' : chunk.slice(bodyEnd);
  return {
    id,
    number,
    date: permalink < 0 ? null : parseSiteDate(decodeEntities(header.slice(permalink))),
    author,
    ...parsePostBody(chunk.slice(bodyStart, bodyEnd < 0 ? undefined : bodyEnd)),
    ignoreUrl: parseActionUrl(footer, 'ignore'),
    reportUrl: parseActionUrl(footer, 'report'),
    // A closed topic has these links too, but they only lead to a refusal.
    quoteUrl: canReply ? parsePostingLink(footer, 'quote') : null,
    editUrl: parsePostingLink(footer, 'edit'),
    messageUrl: parseMessageLink(header),
    ignored: author.id !== null && ignoredIds.has(author.id),
  };
}

export function parseTopic(html: string, requestedOffset: number): TopicPage {
  // [top, id, chunk, id, chunk, ...]
  const parts = html.split(/<!--Begin Msg Number (\d+)-->/);
  const top = parts[0];
  const topic = parseTopicInfo(top);
  if (parts.length < 3 || !topic) throw unrecognisedPage(html, 'topic');

  const ignoredIds = parseIgnoredIds(top);
  const replyUrl = parsePostingLink(top, 'reply');
  const posts: Post[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const number = requestedOffset + posts.length + 1;
    posts.push(parsePost(Number(parts[i]), parts[i + 1], number, ignoredIds, replyUrl !== null));
  }

  const breadcrumbs = parseBreadcrumbs(load(top));
  const pager = parsePager(top);
  // A member can choose longer pages, and a topic of one page has no pager to tell.
  const perPage = pager?.perPage ?? Math.max(POSTS_PER_PAGE, posts.length);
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
    replyUrl,
    trackUrl: parseActionUrl(top, 'Track'),
  };
}
