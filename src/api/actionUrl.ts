import type { MessageFolder } from '@/models/types';
import { queryId } from '@/parsers/html';

import { forumAddress } from './auth';

const PARAMETERS = { ignore: ['topic'], report: ['f', 't', 'p', 'st'] };

// Without the session id, which the forum adds to some links.
const queryPairs = (url: string) =>
  url
    .slice(url.indexOf('?') + 1)
    .split('&')
    .filter((pair) => !/^s=[0-9a-f]*$/.test(pair));

/**
 * The address if it is the forum's link for this action and nothing more. Links can come from
 * outside the app, and the forum acts on some of them without asking.
 */
export function actionUrl(link: string, act: keyof typeof PARAMETERS): string | null {
  const url = forumAddress(link);
  if (!url) return null;
  const [first, ...rest] = queryPairs(url);
  const allowed = new RegExp(`^(?:${PARAMETERS[act].join('|')})=\\d*$`);
  return first === `act=${act}` && rest.every((pair) => allowed.test(pair)) ? url : null;
}

/** The address if it is that of the forum's list of emoticons. */
export function emoticonsPage(link: string): string | null {
  const url = forumAddress(link);
  return url && queryPairs(url).join('&') === 'act=legends&CODE=emoticons' ? url : null;
}

/** The address if it is the forum's link to the first unread post of this topic. */
export function firstUnreadPage(link: string, topicId: number): string | null {
  const url = forumAddress(link);
  const expected = new RegExp(`^(?:f=\\d*&)?showtopic=${topicId}&view=getnewpost$`);
  return url && expected.test(queryPairs(url).join('&')) ? url : null;
}

/** The address if it is the forum's link that searches for the last posts of a member. */
export function memberPostsPage(link: string): string | null {
  const url = forumAddress(link);
  const expected = /^act=Search&CODE=getalluser&mid=\d+$/;
  return url && expected.test(queryPairs(url).join('&')) ? url : null;
}

/** The address if it is the forum's link to the form that adds a member to the contacts. */
export function contactPage(link: string): string | null {
  const url = forumAddress(link);
  return url && /^act=Msg&CODE=02&MID=\d+$/.test(queryPairs(url).join('&')) ? url : null;
}

/** Where one of the messenger's links leads. */
export type MessageTarget = { url: string } & (
  | { kind: 'new' }
  | { kind: 'to'; memberId: number }
  | { kind: 'reply'; memberId: number; messageId: number }
  | { kind: 'read' | 'delete'; messageId: number; folder: MessageFolder }
);

/**
 * Null for anything but the forum's own link to a message, to a form for one, or for deleting one.
 * Following the last kind deletes without asking.
 */
export function messageTarget(link: string): MessageTarget | null {
  const url = forumAddress(link);
  if (!url) return null;
  // The forum itself does not keep to one order.
  const query = queryPairs(url).sort().join('&');
  const id = (name: string) => queryId(`?${query}`, name) ?? 0;
  if (/^CODE=0?4&act=Msg$/.test(query)) return { url, kind: 'new' };
  if (/^CODE=0?4&MID=\d+&act=Msg$/.test(query)) return { url, kind: 'to', memberId: id('MID') };
  if (/^CODE=0?4&MID=\d+&MSID=\d+&act=Msg$/.test(query)) {
    return { url, kind: 'reply', memberId: id('MID'), messageId: id('MSID') };
  }
  const existing = /^CODE=0?([35])&MSID=\d+&VID=(in|sent)&act=Msg$/.exec(query);
  return (
    existing && {
      url,
      kind: existing[1] === '3' ? 'read' : 'delete',
      messageId: id('MSID'),
      folder: existing[2] as MessageFolder,
    }
  );
}

/**
 * The address if it is the forum's link that subscribes to a topic or a section, which it does
 * without asking.
 */
export function trackPage(link: string): string | null {
  const url = forumAddress(link);
  const expected = /^act=Track&f=\d+&(?:t=\d+|type=forum)$/;
  return url && expected.test(queryPairs(url).join('&')) ? url : null;
}

/**
 * The address if it is the forum's link that ends the subscription to this section. The one for all
 * sections differs only in its last parameter.
 */
export function untrackSectionPage(link: string, sectionId: number): string | null {
  const url = forumAddress(link);
  return url && queryPairs(url).join('&') === `act=UserCP&CODE=51&f=${sectionId}` ? url : null;
}

/** What one of the forum's posting forms is for. */
export type PostingTarget = { url: string; forumId: number } & (
  | { kind: 'reply'; topicId: number }
  | { kind: 'quote' | 'edit'; topicId: number; postId: number }
  | { kind: 'newTopic' }
);

/** Null for anything but the forum's own link to one of these forms. */
export function postingTarget(link: string): PostingTarget | null {
  const url = forumAddress(link);
  if (!url) return null;
  const query = queryPairs(url).join('&');
  const id = (name: string) => queryId(`?${query}`, name) ?? 0;
  const forumId = id('f');
  if (/^act=Post&CODE=00&f=\d+$/.test(query)) return { url, forumId, kind: 'newTopic' };
  if (/^act=Post&CODE=02&f=\d+&t=\d+$/.test(query)) {
    return { url, forumId, kind: 'reply', topicId: id('t') };
  }
  if (/^act=Post&CODE=06&f=\d+&t=\d+&p=\d+$/.test(query)) {
    return { url, forumId, kind: 'quote', topicId: id('t'), postId: id('p') };
  }
  if (/^act=Post&CODE=08&f=\d+&t=\d+&p=\d+(?:&st=\d*)?$/.test(query)) {
    return { url, forumId, kind: 'edit', topicId: id('t'), postId: id('p') };
  }
  return null;
}
