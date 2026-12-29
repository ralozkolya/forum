import {
  ForumError,
  type Category,
  type ForumPage,
  type ForumQuery,
  type HomePage,
  type IgnoredMember,
  type Profile,
  type ReportForm,
  type TopicPage,
  type TopicQuery,
} from '@/models/types';
import { POSTS_PER_PAGE, REDIRECT_FORUMS, TOPICS_PER_PAGE } from '@/parsers/constants';
import { detectErrorPage, unrecognisedPage } from '@/parsers/errorPage';
import { parseForum } from '@/parsers/forum';
import { parseCategory, parseHome } from '@/parsers/home';
import { queryId } from '@/parsers/html';
import { parseIgnoredMembers, parseReportForm } from '@/parsers/moderation';
import { parseProfile } from '@/parsers/profile';
import { parseTopic } from '@/parsers/topic';

import { actionUrl } from './actionUrl';
import { fetchPage, fetchRedirect } from './client';
import { memberSession } from './memberSession';
import {
  categoryUrl,
  findPostUrl,
  forumPageUrl,
  homeUrl,
  ignoredMembersUrl,
  pageOffset,
  profileUrl,
  topicPageUrl,
} from './urls';

export { POSTS_PER_PAGE, TOPICS_PER_PAGE };
export {
  categoryUrl,
  forumUrl,
  homeUrl,
  ignoredMembersUrl,
  lastPageOffset,
  parseForumLink,
  profileUrl,
  topicUrl,
  type ForumLink,
} from './urls';

async function load<T>(
  url: string,
  parse: (html: string) => T,
  signal: AbortSignal | undefined,
): Promise<T> {
  const readSession = memberSession.observe();
  const html = await fetchPage(url, signal);
  // Before the dates are parsed, which depend on the member's time zone.
  await readSession(html);
  const sitePage = detectErrorPage(html, url);
  if (sitePage) throw sitePage;
  try {
    return parse(html);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ForumError(error instanceof ForumError ? error.kind : 'parse', message, url);
  }
}

// Members can choose how many items a page holds, so only a guest's offsets are known to be
// multiples of the default.
const offsetStep = (perPage: number) => (memberSession.store.get() ? 1 : perPage);

function assertId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ForumError('not_found', `Invalid id: ${id}`);
  }
}

export async function fetchHome(signal?: AbortSignal): Promise<HomePage> {
  return load(homeUrl(), parseHome, signal);
}

export async function fetchCategory(id: number, signal?: AbortSignal): Promise<Category> {
  assertId(id);
  return load(categoryUrl(id), (html) => parseCategory(html, id), signal);
}

export async function fetchForum(
  id: number,
  query: ForumQuery = {},
  signal?: AbortSignal,
): Promise<ForumPage> {
  assertId(id);
  if (REDIRECT_FORUMS[id] !== undefined) {
    throw new ForumError(
      'site_message',
      `Forum ${id} only redirects to category ${REDIRECT_FORUMS[id]}`,
      categoryUrl(REDIRECT_FORUMS[id]),
    );
  }
  const step = offsetStep(TOPICS_PER_PAGE);
  const offset = pageOffset(query.offset ?? 0, step);
  return load(forumPageUrl(id, query, step), (html) => parseForum(html, offset), signal);
}

export async function fetchTopic(
  id: number,
  query: TopicQuery = {},
  signal?: AbortSignal,
): Promise<TopicPage> {
  assertId(id);
  const step = offsetStep(POSTS_PER_PAGE);
  const offset = pageOffset(query.offset ?? 0, step);
  return load(topicPageUrl(id, offset, step), (html) => parseTopic(html, offset), signal);
}

/** Where the page with the post starts, which depends on how many posts the reader's pages hold. */
export async function fetchPostOffset(
  topicId: number,
  postId: number,
  signal?: AbortSignal,
): Promise<number> {
  assertId(topicId);
  assertId(postId);
  const target = await fetchRedirect(findPostUrl(topicId, postId), signal);
  return queryId(target ?? undefined, 'showtopic') === topicId
    ? (queryId(target ?? undefined, 'st') ?? 0)
    : 0;
}

export async function fetchProfile(id: number, signal?: AbortSignal): Promise<Profile> {
  assertId(id);
  return load(profileUrl(id), parseProfile, signal);
}

export async function fetchIgnoredMembers(signal?: AbortSignal): Promise<IgnoredMember[]> {
  return load(ignoredMembersUrl(), parseIgnoredMembers, signal);
}

/** Takes a post's own report link. Opening it sends nothing to the moderators. */
export async function fetchReportForm(link: string, signal?: AbortSignal): Promise<ReportForm> {
  const url = actionUrl(link, 'report');
  if (!url) throw new ForumError('not_found', 'Not a report link');
  const parse = (html: string) => {
    const form = parseReportForm(html);
    if (!form) throw unrecognisedPage(html, 'report');
    return form;
  };
  return load(url, parse, signal);
}
