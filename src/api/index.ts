import {
  ForumError,
  type Category,
  type ForumPage,
  type ForumQuery,
  type HomePage,
  type TopicPage,
  type TopicQuery,
} from '@/models/types';
import { POSTS_PER_PAGE, REDIRECT_FORUMS, TOPICS_PER_PAGE } from '@/parsers/constants';
import { detectErrorPage } from '@/parsers/errorPage';
import { parseForum } from '@/parsers/forum';
import { parseCategory, parseHome } from '@/parsers/home';
import { parseTopic } from '@/parsers/topic';

import { fetchPage } from './client';
import { categoryUrl, forumPageUrl, homeUrl, pageOffset, topicPageUrl } from './urls';

export { POSTS_PER_PAGE, TOPICS_PER_PAGE };
export {
  categoryUrl,
  forumUrl,
  homeUrl,
  lastPageOffset,
  parseForumLink,
  topicUrl,
  type ForumLink,
} from './urls';

async function load<T>(
  url: string,
  parse: (html: string) => T,
  signal: AbortSignal | undefined,
): Promise<T> {
  const html = await fetchPage(url, signal);
  const sitePage = detectErrorPage(html, url);
  if (sitePage) throw sitePage;
  try {
    return parse(html);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ForumError(error instanceof ForumError ? error.kind : 'parse', message, url);
  }
}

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
  const offset = pageOffset(query.offset ?? 0, TOPICS_PER_PAGE);
  return load(forumPageUrl(id, query), (html) => parseForum(html, offset), signal);
}

export async function fetchTopic(
  id: number,
  query: TopicQuery = {},
  signal?: AbortSignal,
): Promise<TopicPage> {
  assertId(id);
  const offset = pageOffset(query.offset ?? 0, POSTS_PER_PAGE);
  return load(topicPageUrl(id, offset), (html) => parseTopic(html, offset), signal);
}
