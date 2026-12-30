import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Linking, Platform, Share } from 'react-native';

import { forumUrl, parseForumLink } from '@/api';
import { FORUM_ADDRESS } from '@/api/urls';
import type { ForumSummary, Post } from '@/models/types';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';

const FOR_MEMBERS = /^(?:https?:\/\/(?:[\w-]+\.)*forum\.ge\b)?[^:]*[?&;]act=(?:post|msg)\b/i;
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
      // Next to a post even zero is told, because the screen would otherwise ask for its page.
      ...(options.offset || (options.postId && options.offset === 0)
        ? { offset: String(options.offset) }
        : {}),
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

/** Takes a link that the forum's own page has given the member. */
export function openCompose(link: string) {
  router.push({ pathname: '/compose', params: { link } });
}

export function openMessages() {
  router.push('/messages');
}

/** Takes the forum's own link to the message. */
export function openMessage(link: string) {
  router.push({ pathname: '/messages/message', params: { link } });
}

/** Takes the forum's own link to a form for a new message or a reply. */
export function openMessageForm(link: string) {
  router.push({ pathname: '/messages/compose', params: { link } });
}

export function openVerification(url: string | null) {
  router.push({ pathname: '/verify', params: url ? { url } : {} });
}

async function openForumInBrowser(url: string) {
  // Without a named browser, Android may hand the address back to this app.
  const { preferredBrowserPackage } = await WebBrowser.getCustomTabsSupportingBrowsersAsync();
  if (!preferredBrowserPackage) throw new Error('no browser with Custom Tabs');
  await WebBrowser.openBrowserAsync(url, { browserPackage: preferredBrowserPackage });
}

export async function openInBrowser(url: string) {
  try {
    if (!isAllowedUrl(url)) throw new Error('disallowed by robots.txt');
    if (Platform.OS === 'android' && FORUM_ADDRESS.test(url)) {
      await openForumInBrowser(url);
    } else if (/^https?:/i.test(url)) {
      await WebBrowser.openBrowserAsync(url);
    } else {
      await Linking.openURL(url);
    }
  } catch {
    snackbarMessage.set(getStrings().linkFailed);
  }
}

export async function openSystemSettings() {
  try {
    await Linking.openSettings();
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
      // Only the app's own buttons lead to the forum's posting forms and to private messages, which
      // a link could even delete.
      if (FOR_MEMBERS.test(href)) return snackbarMessage.set(getStrings().linkFailed);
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
