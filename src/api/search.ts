import {
  ForumError,
  type FormField,
  type SearchForm,
  type SearchNotice,
  type SearchPage,
  type SearchQuery,
} from '@/models/types';
import { parseRefreshTarget } from '@/parsers/html';
import { parseSearchForm, parseSearchNotice, parseSearchPage } from '@/parsers/search';

import { memberPostsPage } from './actionUrl';
import { encodeForm, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPage } from './client';
import { memberSession } from './memberSession';

// robots.txt closes act=Search to crawlers. Only this module requests it, and only for a person who
// opened the search screen, pressed Search or the button for a member's last posts, or asked for a
// page of results, as their browser would.
const SEARCH_FORM_URL = 'https://forum.ge/?act=Search';

/** The forum refuses shorter searches. In bytes, because it may well count those. */
export const MIN_WORDS_BYTES = 3;

export type SearchAnswer = { kind: 'results'; url: string } | SearchNotice | Unfinished;
export type SearchPageAnswer = { kind: 'page'; page: SearchPage } | SearchNotice;

async function load(url: string, signal?: AbortSignal, body?: string): Promise<string> {
  const readSession = memberSession.observe();
  const html = await fetchPage(url, signal, body);
  await readSession(html);
  return html;
}

export async function fetchSearchForm(signal?: AbortSignal): Promise<SearchForm> {
  return parseSearchForm(await load(SEARCH_FORM_URL, signal));
}

const byteLength = (text: string) => encodeURIComponent(text).replace(/%../g, '.').length;

export function searchProblem({
  words,
  memberName,
}: Pick<SearchQuery, 'words' | 'memberName'>): 'empty' | 'tooShort' | null {
  const text = words.trim();
  if (!text) return memberName.trim() ? null : 'empty';
  return byteLength(text) < MIN_WORDS_BYTES ? 'tooShort' : null;
}

function searchFields(form: SearchForm, query: SearchQuery): FormField[] {
  const forums = query.forums.length > 0 ? query.forums : [form.allForums];
  return [
    ...form.hidden,
    ['keywords', query.words.trim()],
    ['namesearch', query.memberName.trim()],
    ...forums.map((value): FormField => ['forums[]', value]),
    ...(form.hasSubforumsOption && query.includeSubforums
      ? [['searchsubs', '1'] satisfies FormField]
      : []),
    ['prune', query.days],
    ['prune_type', query.dayDirection],
    ['sort_key', query.sortKey],
    ['sort_order', query.sortOrder],
    ['search_in', query.searchIn],
    ['result_type', query.resultType],
  ];
}

// The forum prints the words into its links as they are. OkHttp would encode these characters, and
// the page would then seem to come from another address than the one asked for.
const encodeAddress = (url: string) =>
  url
    .replace(/%(?![0-9a-f]{2})|[^\x21-\x7e]+|["#<>\\]/gi, encodeURIComponent)
    .replace(/'/g, '%27');

/** The id of the search whose results the address shows, or null for any other address. */
function searchIdOf(url: string | null): string | null {
  const query = url && /\?(.*)$/.exec(url)?.[1].split('&');
  if (!query || !query.includes('act=Search') || !query.includes('CODE=show')) return null;
  return query.map((pair) => /^searchid=([0-9a-f]+)$/i.exec(pair)?.[1]).find(Boolean) ?? null;
}

const resultsAddress = (raw: string) => forumAddress(encodeAddress(raw));

// Results are only fetched for searches made here, so that no link can make the app ask for them.
const startedSearches = new Set<string>();

async function startSearch(
  address: string,
  signal: AbortSignal | undefined,
  body?: string,
): Promise<SearchAnswer> {
  try {
    const answer = await load(address, signal, body);
    const target = parseRefreshTarget(answer);
    if (target === null) return parseSearchNotice(answer) ?? { kind: 'failed' };
    const url = resultsAddress(target);
    const searchId = searchIdOf(url);
    if (!url || !searchId) return { kind: 'failed' };
    startedSearches.add(searchId);
    return { kind: 'results', url };
  } catch (error) {
    return unfinished(error, address);
  }
}

/** Sends the search once. The address it gives has not been requested yet. */
export async function sendSearch(
  form: SearchForm,
  query: SearchQuery,
  signal?: AbortSignal,
): Promise<SearchAnswer> {
  const action = forumAddress(form.action);
  if (!action || searchProblem(query)) return { kind: 'failed' };
  return startSearch(action, signal, encodeForm(searchFields(form, query)));
}

/** Takes the link from a member's profile. Like `sendSearch`, it only starts the search. */
export async function searchMemberPosts(link: string, signal?: AbortSignal): Promise<SearchAnswer> {
  const url = memberPostsPage(link);
  return url ? startSearch(url, signal) : { kind: 'failed' };
}

/** The address is the one a search gave, or that of another page of the same results. */
export async function fetchSearchPage(
  address: string,
  offset = 0,
  signal?: AbortSignal,
): Promise<SearchPageAnswer> {
  const base = resultsAddress(address);
  const searchId = searchIdOf(base);
  if (!base || !searchId || !startedSearches.has(searchId)) {
    throw new ForumError('not_found', 'Not the results of a search made in the app');
  }
  const url = offset > 0 ? `${base}&st=${offset}` : base;
  const html = await load(url, signal);
  const notice = parseSearchNotice(html);
  return notice ?? { kind: 'page', page: parseSearchPage(html, offset) };
}
