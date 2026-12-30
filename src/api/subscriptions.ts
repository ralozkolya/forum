import type { SubscribedSection, SubscriptionForm, SubscriptionList } from '@/models/types';
import { detectErrorPage } from '@/parsers/errorPage';
import { parseRefreshTarget } from '@/parsers/html';
import {
  isAlreadySubscribed,
  isSubscriptionAdded,
  parseSectionSubscriptions,
  parseSubscriptions,
} from '@/parsers/subscriptions';

import { trackPage, untrackSectionPage } from './actionUrl';
import { encodeForm, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPage, fetchUnfollowed, sendForm, type PageAnswer } from './client';
import { memberSession } from './memberSession';
import { homeUrl } from './urls';

const TOPICS_URL = 'https://forum.ge/?act=UserCP&CODE=26';
const SECTIONS_URL = 'https://forum.ge/?act=UserCP&CODE=50';
const TOPICS = /[?&]act=UserCP&CODE=26(?:&|$)/;
const SECTIONS = /[?&]act=UserCP&CODE=50(?:&|$)/;
// "The beginning": without it the forum leaves out topics without a post in the last 30 days.
const OF_ANY_AGE = encodeForm([['datecut', '1000']]);

type Refused = { kind: 'refused'; message: string };
export type SubscribeResult = { kind: 'subscribed' } | { kind: 'already' } | Refused | Unfinished;
export type UnsubscribeResult = { kind: 'unsubscribed' } | Refused | Unfinished;

const FAILED = { kind: 'failed' } as const;

function refusalOf(html: string): Refused | typeof FAILED {
  const message = detectErrorPage(html)?.message;
  return message ? { kind: 'refused', message } : FAILED;
}

async function fetchList(url: string, signal?: AbortSignal, body?: string): Promise<string> {
  const readSession = memberSession.observe();
  const html = await fetchPage(url, signal, body);
  // Before the dates are parsed, which depend on the member's time zone.
  await readSession(html);
  return html;
}

export async function fetchSubscriptions(signal?: AbortSignal): Promise<SubscriptionList> {
  const [topics, sections] = await Promise.all([
    fetchList(TOPICS_URL, signal, OF_ANY_AGE),
    fetchList(SECTIONS_URL, signal),
  ]);
  return { ...parseSubscriptions(topics), sections: parseSectionSubscriptions(sections) };
}

/**
 * Takes the topic's or the section's own link. robots.txt closes act=Track to crawlers. Only this
 * function requests it, and only for a member who pressed Subscribe, as their browser would.
 */
export async function subscribe(trackHref: string): Promise<SubscribeResult> {
  const url = trackPage(trackHref);
  if (!url || !memberSession.store.get()) return FAILED;
  try {
    const readSession = memberSession.observe();
    const { html } = await fetchUnfollowed(url);
    await readSession(html);
    if (isSubscriptionAdded(html)) return { kind: 'subscribed' };
    return isAlreadySubscribed(html) ? { kind: 'already' } : refusalOf(html);
  } catch (error) {
    // Never the link itself: the browser check would open it and so follow it.
    return unfinished(error, homeUrl());
  }
}

/** Whether the form ends subscriptions, and only that. */
function isUnsubscribing({ hidden }: SubscriptionForm): boolean {
  const value = (name: string) => hidden.find(([field]) => field === name)?.[1];
  return value('act') === 'UserCP' && value('CODE') === '27';
}

/** The answer is either the list itself or leads to it. */
async function endSubscription(
  request: () => Promise<PageAnswer>,
  list: RegExp,
  isGoneFrom: (html: string) => boolean,
): Promise<UnsubscribeResult> {
  try {
    const readSession = memberSession.observe();
    const { redirect, html } = await request();
    await readSession(html);
    const target = redirect ?? parseRefreshTarget(html);
    const isDone =
      target === null
        ? !detectErrorPage(html) && isGoneFrom(html)
        : list.test(forumAddress(target) ?? '');
    return isDone ? { kind: 'unsubscribed' } : refusalOf(html);
  } catch (error) {
    return unfinished(error, homeUrl());
  }
}

export async function unsubscribe(
  form: SubscriptionForm,
  subscriptionId: number,
): Promise<UnsubscribeResult> {
  const url = forumAddress(form.action);
  if (!url || !isUnsubscribing(form) || !memberSession.store.get()) return FAILED;
  const body = encodeForm([...form.hidden, [`id-${subscriptionId}`, 'yes']]);
  return endSubscription(
    () => sendForm(url, body),
    TOPICS,
    (html) => parseSubscriptions(html).topics.every((topic) => topic.subscriptionId !== subscriptionId),
  );
}

export async function unsubscribeFromSection({
  id,
  unsubscribeUrl,
}: SubscribedSection): Promise<UnsubscribeResult> {
  const url = untrackSectionPage(unsubscribeUrl, id);
  if (!url || !memberSession.store.get()) return FAILED;
  return endSubscription(
    () => fetchUnfollowed(url),
    SECTIONS,
    (html) => parseSectionSubscriptions(html).every((section) => section.id !== id),
  );
}
