import type { ForumQuery } from '@/models/types';
import { POSTS_PER_PAGE, REDIRECT_FORUMS, TOPICS_PER_PAGE } from '@/parsers/constants';
import { decodeEntities, queryId } from '@/parsers/html';

const BASE = 'https://forum.ge/';
export const FORUM_ADDRESS = /^https?:\/\/(?:www\.)?forum\.ge(?=[/?#]|$)/i;

export type ForumLink =
  | { kind: 'topic'; id: number; offset: number; postId: number | null }
  | { kind: 'forum'; id: number; offset: number }
  | { kind: 'category'; id: number }
  | { kind: 'profile'; id: number }
  | { kind: 'home' };

export function pageOffset(offset: number, perPage: number): number {
  return Number.isFinite(offset) && offset > 0 ? Math.floor(offset / perPage) * perPage : 0;
}

export function lastPageOffset(totalItems: number, perPage: number): number {
  return totalItems > 0 && perPage > 0 ? pageOffset(totalItems - 1, perPage) : 0;
}

const withOffset = (url: string, offset: number) => (offset > 0 ? `${url}&st=${offset}` : url);

export function homeUrl(): string {
  return BASE;
}

export function categoryUrl(id: number): string {
  return `${BASE}?act=SC&c=${id}`;
}

export function forumUrl(id: number, offset = 0): string {
  return withOffset(`${BASE}?showforum=${id}`, pageOffset(offset, TOPICS_PER_PAGE));
}

export function topicUrl(id: number, offset = 0): string {
  return withOffset(`${BASE}?showtopic=${id}`, pageOffset(offset, POSTS_PER_PAGE));
}

export function profileUrl(id: number): string {
  return `${BASE}?showuser=${id}`;
}

// No prune_day: asking a busy forum for topics of every age takes the server several seconds
// for a member, so each forum keeps its own age filter, as on the website.
export function forumPageUrl(id: number, query: ForumQuery = {}, step = TOPICS_PER_PAGE): string {
  const sortBy = query.sortDirection === 'asc' ? 'A-Z' : 'Z-A';
  const offset = pageOffset(query.offset ?? 0, step);
  return `${BASE}?showforum=${id}&sort_key=${query.sortKey ?? 'last_post'}&sort_by=${sortBy}&st=${offset}`;
}

export function ignoredMembersUrl(): string {
  return `${BASE}?act=ignore`;
}

export function topicPageUrl(id: number, offset = 0, step = POSTS_PER_PAGE): string {
  return `${BASE}?showtopic=${id}&st=${pageOffset(offset, step)}`;
}

export function findPostUrl(topicId: number, postId: number): string {
  return `${BASE}?showtopic=${topicId}&view=findpost&p=${postId}`;
}

export function parseForumLink(href: string): ForumLink | null {
  const url = decodeEntities(href.trim());
  const parts =
    /^(?:(?:https?:)?\/\/(?:www\.)?forum\.ge(?=[/?#]|$))?\/?(?:index\.php)?(\?[^#]*)?(#.*)?$/i.exec(url);
  if (!parts || !url || url.startsWith('#')) return null;
  const query = parts[1] ?? '';
  const hash = parts[2] ?? '';
  const act = /[?&]act=([^&]*)/.exec(query)?.[1] ?? null;

  const topicId = queryId(query, 'showtopic') ?? (act === 'ST' ? queryId(query, 't') : null);
  if (topicId !== null && (act === null || act === 'ST')) {
    const entry = /^#entry(\d+)$/.exec(hash);
    const isFindPost = /[?&]view=findpost(?:&|$)/.test(query);
    return {
      kind: 'topic',
      id: topicId,
      offset: pageOffset(queryId(query, 'st') ?? 0, POSTS_PER_PAGE),
      postId: entry ? Number(entry[1]) : isFindPost ? queryId(query, 'p') : null,
    };
  }

  const forumId = queryId(query, 'showforum') ?? (act === 'SF' ? queryId(query, 'f') : null);
  if (forumId !== null && (act === null || act === 'SF')) {
    const category = REDIRECT_FORUMS[forumId];
    if (category !== undefined) return { kind: 'category', id: category };
    return {
      kind: 'forum',
      id: forumId,
      offset: pageOffset(queryId(query, 'st') ?? 0, TOPICS_PER_PAGE),
    };
  }

  const categoryId = queryId(query, 'c');
  if (categoryId !== null && (act === null || act === 'SC')) return { kind: 'category', id: categoryId };

  const memberId = queryId(query, 'showuser');
  if (memberId !== null && act === null) return { kind: 'profile', id: memberId };

  const isHome = act === 'idx' || /^\??(?:s=[0-9a-f]*)?&*$/i.test(query);
  return isHome ? { kind: 'home' } : null;
}
