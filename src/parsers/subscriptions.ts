import { load } from 'cheerio/slim';

import type { SubscribedSection, SubscribedTopic, TopicSubscriptions } from '@/models/types';

import { POSTS_PER_PAGE } from './constants';
import { parseSiteDate } from './dates';
import { detectErrorPage, unrecognisedPage } from './errorPage';
import { parseUnread } from './forum';
import { cleanText, parseCount, queryId, type Dom, type Selection } from './html';

function parseRows<T>(
  $: Dom,
  list: Selection,
  parseRow: (row: Selection, heading: string) => T | null,
): T[] {
  let heading = '';
  const items: T[] = [];
  for (const element of list.find('tr').toArray()) {
    const row = $(element);
    const headingCell = row.children('td.darkrow3');
    if (headingCell.length > 0) heading = cleanText(headingCell.text());
    const item = parseRow(row, heading);
    if (item) items.push(item);
  }
  return items;
}

function parseTopicRow(row: Selection, sectionName: string): SubscribedTopic | null {
  const cells = row.children('td');
  const link = cells.eq(1).find('a[href*="act=ST"]').first();
  const id = queryId(link.attr('href'), 't');
  const box = cells.last().find('input[type="checkbox"]').attr('name') ?? '';
  const subscriptionId = /^id-(\d+)$/.exec(box)?.[1];
  if (id === null || !subscriptionId) return null;
  const replies = parseCount(cells.eq(2).text()) ?? 0;
  const lastPost = cleanText(cells.eq(4).text());
  return {
    subscriptionId: Number(subscriptionId),
    id,
    forumId: queryId(link.attr('href'), 'f'),
    title: cleanText(link.text()),
    sectionName,
    lastPostAt: parseSiteDate(lastPost),
    lastPosterName: /\bBy:\s*(.+)$/.exec(lastPost)?.[1] ?? null,
    // The rows have no links to the topic's pages.
    lastPageOffset: Math.floor(replies / POSTS_PER_PAGE) * POSTS_PER_PAGE,
    ...parseUnread(cells.eq(1), cells.eq(0).find('img').attr('src') ?? ''),
  };
}

export function parseSubscriptions(html: string): TopicSubscriptions {
  const $ = load(html);
  // The lists of messages have a form of the same name.
  const form = $('form[name="mutliact"]')
    .filter((_, element) => $(element).find('input[name="act"][value="UserCP"]').length > 0)
    .first();
  const action = form.attr('action');
  if (!action) throw unrecognisedPage(html, 'subscription list');
  return {
    form: {
      action,
      hidden: form
        .find('input[type="hidden"][name]')
        .toArray()
        .map((input) => [$(input).attr('name') ?? '', $(input).attr('value') ?? '']),
    },
    topics: parseRows($, form, parseTopicRow),
  };
}

function parseSectionRow(row: Selection, categoryName: string): SubscribedSection | null {
  const cells = row.children('td');
  const link = cells.eq(1).find('a[href*="act=SF"]').first();
  const id = queryId(link.attr('href'), 'f');
  const unsubscribeUrl = cells.eq(1).find('a[href*="CODE=51"]').attr('href');
  if (id === null || !unsubscribeUrl) return null;
  return {
    id,
    name: cleanText(link.text()),
    categoryName,
    unread: /\/f_on\.gif/.test(cells.eq(0).find('img').attr('src') ?? ''),
    unsubscribeUrl,
  };
}

export function parseSectionSubscriptions(html: string): SubscribedSection[] {
  const $ = load(html);
  // Even an empty list has the link that ends every subscription.
  const table = $('a[href$="act=UserCP&CODE=51&f=all"]').closest('table');
  if (table.length === 0) throw unrecognisedPage(html, 'section subscription list');
  return parseRows($, table, parseSectionRow);
}

export const isSubscriptionAdded = (html: string): boolean =>
  html.includes('Your subscription has been added');

export const isAlreadySubscribed = (html: string): boolean =>
  /already subscribed to this topic/i.test(detectErrorPage(html)?.message ?? '');
