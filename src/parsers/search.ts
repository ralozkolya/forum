import { load } from 'cheerio/slim';

import type {
  BlockNode,
  ForumRef,
  InlineNode,
  SearchForm,
  SearchForum,
  SearchNotice,
  SearchOption,
  SearchPage,
  SearchPost,
  SearchResult,
} from '@/models/types';

import { parsePostBody } from './body';
import { parseSiteDate } from './dates';
import { detectErrorPage, unrecognisedPage } from './errorPage';
import { parsePages } from './forum';
import { cleanText, decodeEntities, parseCount, queryId, type Dom, type Selection } from './html';
import { parsePager, parseUser } from './shared';

const RESULTS_PER_PAGE = 25;
const MAX_EXCERPT_LENGTH = 300;

const optionOf = (element: Selection): SearchOption => ({
  value: element.attr('value') ?? '',
  label: cleanText(element.text()),
});

function parseSelect($: Dom, form: Selection, name: string) {
  const options = form.find(`select[name="${name}"] option[value]`);
  const selected = options.filter('[selected]').first();
  return {
    options: options.toArray().map((element) => optionOf($(element))),
    selected: (selected.length ? selected : options.first()).attr('value') ?? '',
  };
}

function parseRadios($: Dom, form: Selection, name: string) {
  const inputs = form.find(`input[type="radio"][name="${name}"]`);
  const checked = inputs.filter('[checked]').first();
  return {
    options: inputs.toArray().map((element) => ({
      value: $(element).attr('value') ?? '',
      label: cleanText(form.find(`label[for="${$(element).attr('id')}"]`).text()),
    })),
    selected: (checked.length ? checked : inputs.first()).attr('value') ?? '',
  };
}

// The tree is drawn with two dots for every level below the categories.
function parseForumOption({ value, label }: SearchOption): SearchForum {
  const dots = /^[·\s]*/.exec(label)?.[0] ?? '';
  return {
    value,
    name: label.slice(dots.length).replace(/\s*\(Sub Category\)$/, ''),
    depth: Math.floor(dots.replace(/\s/g, '').length / 2),
  };
}

export function parseSearchForm(html: string): SearchForm {
  const $ = load(html);
  const form = $('form[method="post" i][action*="act=Search"]').first();
  const action = form.attr('action');
  if (!action || form.find('input[name="keywords"]').length === 0) {
    throw unrecognisedPage(html, 'search form');
  }
  const forums = parseSelect($, form, 'forums[]').options;
  const all = forums.find(({ value }) => value === 'all');
  const subforums = form.find('input[type="checkbox"][name="searchsubs"]');
  const days = parseSelect($, form, 'prune');
  const dayDirections = parseRadios($, form, 'prune_type');
  const sortKeys = parseSelect($, form, 'sort_key');
  const sortOrders = parseRadios($, form, 'sort_order');
  const searchIn = parseRadios($, form, 'search_in');
  const resultTypes = parseRadios($, form, 'result_type');
  return {
    action,
    hidden: form
      .find('input[type="hidden"][name]')
      .toArray()
      .map((input) => [$(input).attr('name') ?? '', $(input).attr('value') ?? '']),
    allForums: all?.value ?? 'all',
    forums: forums.filter((option) => option !== all).map(parseForumOption),
    hasSubforumsOption: subforums.length > 0,
    searchIn: searchIn.options,
    resultTypes: resultTypes.options,
    days: days.options,
    dayDirections: dayDirections.options,
    sortKeys: sortKeys.options,
    sortOrders: sortOrders.options,
    defaults: {
      forums: [],
      includeSubforums: subforums.is('[checked]'),
      searchIn: searchIn.selected,
      resultType: resultTypes.selected,
      days: days.selected,
      dayDirection: dayDirections.selected,
      sortKey: sortKeys.selected,
      sortOrder: sortOrders.selected,
    },
  };
}

/** Where the "please stand by" answer to a search leads. */
export function parseSearchTarget(html: string): string | null {
  const refresh = /<meta http-equiv=(['"])refresh\1 content=(['"])\d+;\s*url=(.*?)\2/i.exec(html);
  return refresh && decodeEntities(refresh[3]);
}

/** Null for a page that is not a message of the forum. */
export function parseSearchNotice(html: string): SearchNotice | null {
  const error = detectErrorPage(html);
  if (!error) return null;
  const { kind, message } = error;
  if (kind === 'no_permission') return { kind: 'signInNeeded' };
  if (/did not find any matches/i.test(message)) return { kind: 'nothingFound' };
  // The forum was never seen to answer this. The wording is that of IPB 1.3.
  if (/flood control|please wait \d+ sec/i.test(message)) {
    const seconds = /(\d+)\s*sec/i.exec(message);
    return { kind: 'flood', seconds: seconds ? Number(seconds[1]) : null };
  }
  const tooShort = /keywords were below (\d+) characters/i.exec(message);
  if (tooShort) return { kind: 'badWords', minLength: Number(tooShort[1]) };
  return { kind: 'message', text: message };
}

function parseForumLink(scope: Selection): ForumRef | null {
  const link = scope.find('a[href*="showforum="]').first();
  const id = queryId(link.attr('href'), 'showforum');
  return id === null ? null : { id, name: cleanText(link.text()) };
}

// Unlike in a forum's own list, a column for the forum stands before the starter's.
const TOPIC_COLUMNS = 8;

function parseTopicResult(cells: Selection): SearchResult | null {
  const titleCell = cells.eq(2);
  const anchor = titleCell.find('a[href*="showtopic="]').first();
  const id = queryId(anchor.attr('href'), 'showtopic');
  if (id === null) return null;
  const statusIcon = cells.eq(0).find('img').attr('src') ?? '';
  const last = cells.eq(7);
  return {
    type: 'topic',
    topic: {
      id,
      title: cleanText(anchor.text()),
      description: cleanText(titleCell.children('span.desc').first().text()) || null,
      pinned: false,
      locked: statusIcon.includes('f_closed'),
      poll:
        statusIcon.includes('f_poll') || titleCell.find('img[src*="/icons/poll.gif"]').length > 0,
      movedToForumId: null,
      starter: parseUser(cells.eq(4)),
      startedAt: null,
      replyCount: parseCount(cells.eq(5).text()),
      viewCount: parseCount(cells.eq(6).text()),
      lastPostAt: parseSiteDate(last.text()),
      lastPoster: parseUser(last),
      ...parsePages(titleCell),
    },
    forum: parseForumLink(cells.eq(3)),
  };
}

const inlineText = (nodes: InlineNode[]): string =>
  nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return node.text;
        case 'link':
          return inlineText(node.children);
        case 'emoticon':
          return '';
        case 'lineBreak':
          return ' ';
      }
    })
    .join('');

// What others wrote is left out, and so is what a spoiler hides.
function excerptOf(blocks: BlockNode[]): string | null {
  const text = cleanText(
    blocks
      .map((block) =>
        block.type === 'paragraph'
          ? inlineText(block.children)
          : block.type === 'code'
            ? block.text
            : '',
      )
      .join(' '),
  );
  const characters = [...text];
  return characters.length > MAX_EXCERPT_LENGTH
    ? `${characters.slice(0, MAX_EXCERPT_LENGTH).join('').trimEnd()}…`
    : text || null;
}

const POST_START = /<div class="tableborder">\s*(?=<div class="maintitle">)/;
// The quotes in a post close tags of the table around it, so the page is cut up as text.
const POST_BODY =
  /<td class='post2' align='left' width="100%">([\s\S]*)<\/td>\s*<\/tr>\s*<tr>\s*<td class='row4\b/;

function parsePostResult(chunk: string): SearchPost | null {
  const body = POST_BODY.exec(chunk);
  if (!body) return null;
  const header = load(chunk.slice(0, body.index), null, false).root();
  const footer = load(chunk.slice(body.index + body[0].length), null, false).root();
  const title = header.find('.maintitle a[href*="showtopic="]').first();
  const topicId = queryId(title.attr('href'), 'showtopic');
  const id = queryId(footer.find('a[href*="view=findpost"]').first().attr('href'), 'p');
  if (topicId === null || id === null) return null;
  return {
    id,
    topicId,
    topicTitle: cleanText(title.text()),
    forum: parseForumLink(footer),
    author: parseUser(header.find('.normalname, .unreg').first()),
    date: parseSiteDate(/Posted on:([^<]*)/.exec(chunk.slice(0, body.index))?.[1]),
    excerpt: excerptOf(parsePostBody(body[1]).body),
  };
}

const present = <T>(value: T | null): value is T => value !== null;

export function parseSearchPage(html: string, requestedOffset: number): SearchPage {
  const $ = load(html);
  const topics = $('tr')
    .toArray()
    .map((row) => $(row).children('td'))
    .filter((cells) => cells.length === TOPIC_COLUMNS)
    .map(parseTopicResult)
    .filter(present);
  const posts = html
    .split(POST_START)
    .map(parsePostResult)
    .filter(present)
    .map((post): SearchResult => ({ type: 'post', post }));
  const results = posts.length > 0 ? posts : topics;
  if (results.length === 0) throw unrecognisedPage(html, 'search results');

  const pager = parsePager(html);
  const perPage = pager?.perPage ?? Math.max(RESULTS_PER_PAGE, results.length);
  const totalItems = pager?.totalItems ?? requestedOffset + results.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const pagesUrl = /multi_page_jump\('([^']*)',\s*\d+,\s*\d+\)/.exec(html);
  return {
    results,
    pagination: {
      offset: requestedOffset,
      perPage,
      totalItems,
      currentPage:
        pager?.currentPage ?? Math.min(totalPages, Math.floor(requestedOffset / perPage) + 1),
      totalPages,
    },
    pagesUrl: pagesUrl && decodeEntities(pagesUrl[1]),
  };
}
