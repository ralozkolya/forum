import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Share } from 'react-native';

import { forumUrl, parseForumLink } from '@/api';
import type { ForumSummary, Post } from '@/models/types';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';

const DISALLOWED_BY_ROBOTS = /[?&;](?:view=get(?:last|new)post|act=(?:print|search))\b/i;

export function isAllowedUrl(url: string): boolean {
  return !(/^https?:\/\/(?:[\w-]+\.)*forum\.ge\b/i.test(url) && DISALLOWED_BY_ROBOTS.test(url));
}

export function openTopic(id: number, options: { title?: string | null; offset?: number; postId?: number } = {}) {
  router.push({
    pathname: '/topic/[id]',
    params: {
      id: String(id),
      ...(options.title ? { title: options.title } : {}),
      ...(options.offset ? { offset: String(options.offset) } : {}),
      ...(options.postId ? { post: String(options.postId) } : {}),
    },
  });
}

export function openForum(id: number, name?: string) {
  router.push({ pathname: '/forum/[id]', params: { id: String(id), ...(name ? { name } : {}) } });
}

export function openCategory(id: number) {
  router.push({ pathname: '/category/[id]', params: { id: String(id) } });
}

export function openProfile(id: number, name?: string) {
  router.push({ pathname: '/user/[id]', params: { id: String(id), ...(name ? { name } : {}) } });
}

export function openSearch(forumId?: number) {
  router.push({ pathname: '/search', params: forumId ? { forum: String(forumId) } : {} });
}

/** Takes the address a search of the member's has just given. */
export function openSearchResults(url: string, query: string) {
  router.push({ pathname: '/search/results', params: { url, query } });
}

export function openSignIn() {
  router.push('/sign-in');
}

export function openIgnoredMembers() {
  router.push('/ignored');
}

export function openReport({ author, number, reportUrl }: Post) {
  if (!reportUrl) return;
  router.push({
    pathname: '/report',
    params: { url: reportUrl, author: author.name, number: String(number) },
  });
}

export function openVerification(url: string | null) {
  router.push({ pathname: '/verify', params: url ? { url } : {} });
}

export async function openInBrowser(url: string) {
  try {
    if (!isAllowedUrl(url)) throw new Error('disallowed by robots.txt');
    if (/^https?:/i.test(url)) {
      await WebBrowser.openBrowserAsync(url);
    } else {
      await Linking.openURL(url);
    }
  } catch {
    snackbarMessage.set(getStrings().linkFailed);
  }
}

export function openForumSummary(forum: ForumSummary) {
  if (forum.redirect?.kind === 'category') {
    openCategory(forum.redirect.id);
  } else if (forum.redirect?.kind === 'external') {
    void openInBrowser(forumUrl(forum.id));
  } else {
    openForum(forum.id, forum.name);
  }
}

export function openLink(href: string) {
  const link = parseForumLink(href);
  switch (link?.kind) {
    case 'topic':
      return openTopic(link.id, { offset: link.offset });
    case 'forum':
      return openForum(link.id);
    case 'category':
      return openCategory(link.id);
    case 'profile':
      return openProfile(link.id);
    case 'home':
      return router.dismissTo('/');
    default:
      return void openInBrowser(href);
  }
}

export async function shareUrl(url: string, title?: string) {
  try {
    await Share.share({ message: title ? `${title}\n${url}` : url });
  } catch {
    snackbarMessage.set(getStrings().linkFailed);
  }
}
