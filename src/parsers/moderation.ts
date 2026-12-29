import { load } from 'cheerio/slim';

import type { CalendarDate, FormField, IgnoredMember, ReportForm } from '@/models/types';

import { unrecognisedPage } from './errorPage';
import { cleanText, parseCount, queryId } from './html';

const LIST_HEADING = 'იგნორირებული ფორუმელები';

function parseIsoDate(text: string): CalendarDate | null {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(text) : NaN;
  return Number.isNaN(date) ? null : date;
}

export function parseIgnoredMembers(html: string): IgnoredMember[] {
  const $ = load(html);
  if (!cleanText($('#navstrip').text()).endsWith(LIST_HEADING)) {
    throw unrecognisedPage(html, 'ignored members');
  }
  return $('td a[href*="act=ignore"]')
    .toArray()
    .map((element) => {
      const toggleUrl = $(element).attr('href') ?? '';
      // The forum calls the member "topic" here.
      const id = queryId(toggleUrl, 'topic');
      if (id === null) throw unrecognisedPage(html, 'ignored members');
      const cells = $(element).closest('tr').children('td');
      const text = (index: number) => cleanText(cells.eq(index).text());
      return {
        id,
        name: text(0),
        joined: parseIsoDate(text(1)),
        postCount: parseCount(text(2)),
        toggleUrl,
      };
    });
}

/** Null for a page without the form, such as the answer to a report that was sent. */
export function parseReportForm(html: string): ReportForm | null {
  const $ = load(html);
  const form = $('form[method="post" i][action*="act=report"]').first();
  const message = form.find('textarea[name]').first();
  const action = form.attr('action');
  const messageField = message.attr('name');
  if (!action || !messageField) return null;
  return {
    action,
    hidden: form
      .find('input[type="hidden"][name], input[type="submit"][name]')
      .toArray()
      .map((input): FormField => [$(input).attr('name') ?? '', $(input).attr('value') ?? '']),
    messageField,
    maxLength: parseCount(message.attr('maxlength') ?? '') || null,
  };
}
