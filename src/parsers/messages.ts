import { load } from 'cheerio/slim';

import type {
  MessageFolder,
  MessageForm,
  MessageList,
  MessageSummary,
  PrivateMessage,
} from '@/models/types';

import { parsePostBody } from './body';
import { parseSiteDate } from './dates';
import { unrecognisedPage } from './errorPage';
import { cleanText, decodeEntities, htmlToText, queryId, type Dom, type Selection } from './html';
import { buttonOf, defaultsOf, editorToolsOf, fieldOf } from './posting';
import { parseAvatarUrl, parsePager } from './shared';

// The forum puts this before the subject of every copy it keeps for the sender.
const SENT_PREFIX = /^Sent:\s+/;

const subjectOf = (text: string, folder: MessageFolder) =>
  folder === 'sent' ? text.replace(SENT_PREFIX, '') : text;

function parseRow($: Dom, row: Selection, folder: MessageFolder): MessageSummary | null {
  const link = row.find('a[href*="MSID="]').first();
  const url = link.attr('href');
  const id = queryId(url, 'MSID');
  if (!url || id === null) return null;
  const cells = row.children('td');
  const member = cells.eq(2);
  const profile = member.find('a[href*="showuser="]').first();
  return {
    id,
    subject: subjectOf(cleanText(link.text()), folder),
    member:
      profile.length > 0
        ? { id: queryId(profile.attr('href'), 'showuser'), name: cleanText(profile.text()) }
        : // Without the links that follow the name.
          { id: null, name: cleanText(member.text().split('[')[0]) },
    date: parseSiteDate(cells.eq(3).text()),
    // What the page's "Select read messages" goes by.
    unread: row.find(`input[type="hidden"][name="${id}"]`).attr('value') === '0',
    url,
  };
}

export function parseMessageList(
  html: string,
  folder: MessageFolder,
  requestedOffset: number,
): MessageList {
  const $ = load(html);
  const form = $('form[name="mutliact"]').first();
  if (form.length === 0) throw unrecognisedPage(html, 'message list');
  const messages = form
    .find('tr')
    .toArray()
    .flatMap((row) => parseRow($, $(row), folder) ?? []);
  // The page was never seen with a pager. The forum's other lists all have the same one.
  const pager = parsePager(html);
  const perPage = pager?.perPage ?? Math.max(1, messages.length);
  const totalItems = pager?.totalItems ?? requestedOffset + messages.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  return {
    messages,
    pagination: {
      offset: requestedOffset,
      perPage,
      totalItems,
      currentPage:
        pager?.currentPage ?? Math.min(totalPages, Math.floor(requestedOffset / perPage) + 1),
      totalPages,
    },
  };
}

// The message can hold any markup, so the page is cut up as text.
const TEXT_START = "<td width='100%' valign='top' class='post1'><span class='postcolor'>";
const TEXT_END = /<\/td>\s*<\/tr>\s*<tr>\s*<td class='darkrow3' align='left'>/g;
const HEADING = /<!-- POSTED DATE DIV -->[\s\S]*?<b>([\s\S]*?)<\/b>([^<]*)</;

export function parseMessage(html: string, id: number, folder: MessageFolder): PrivateMessage {
  const start = html.indexOf(TEXT_START);
  const end = [...html.matchAll(TEXT_END)].pop()?.index ?? -1;
  const top = html.slice(Math.max(0, html.indexOf('id="ucpcontent"')), Math.max(0, start));
  const heading = HEADING.exec(top);
  if (start < 0 || end < start || !heading) throw unrecognisedPage(html, 'message');
  const $ = load(top, null, false);
  const author = $('.normalname').first();
  const details = $('.postdetails').last();
  const linkOf = (code: string) =>
    new RegExp(`<a href='([^']*[?&;]CODE=${code}&[^']*MSID=${id}(?!\\d)[^']*)'`).exec(
      // The link for passing the message on to someone else comes first and looks much the same.
      top.replace(/<a href='[^']*fwd=1'/g, ''),
    )?.[1];
  const [reply, remove] = [linkOf('04'), linkOf('05')];
  return {
    id,
    subject: subjectOf(htmlToText(heading[1]), folder),
    date: parseSiteDate(heading[2]),
    author: {
      id: queryId(author.find('a').attr('href'), 'showuser'),
      name: cleanText(author.text()),
      group: /Group: ([^\n<]+)/.exec(details.text())?.[1].trim() ?? null,
      avatarUrl: parseAvatarUrl(details.find('img[src*="/avatars/"]').first().attr('src')),
    },
    ...bodyOf(html.slice(start + TEXT_START.length, end)),
    replyUrl: reply ? decodeEntities(reply) : null,
    deleteUrl: remove ? decodeEntities(remove) : null,
  };
}

function bodyOf(region: string): Pick<PrivateMessage, 'body' | 'signature'> {
  const { body, signature } = parsePostBody(region);
  return { body, signature };
}

const KEEP_COPY = 'add_sent';

/** What the form that adds a contact sends as it stands. Null for a page without the form. */
export function parseContactForm(html: string): Pick<MessageForm, 'action' | 'fields'> | null {
  const $ = load(html);
  const form = $('form[method="post" i]:has(input[name="mem_name"])').first();
  const action = form.attr('action');
  if (!action) return null;
  const valueOf = (selector: string) => form.find(selector).first().attr('value') ?? '';
  const allowed =
    valueOf('select[name="allow_msg"] option[selected]') ||
    valueOf('select[name="allow_msg"] option');
  return {
    action,
    fields: [
      ...defaultsOf($, form),
      ['mem_name', valueOf('input[name="mem_name"]')],
      ['mem_desc', valueOf('input[name="mem_desc"]')],
      ['allow_msg', allowed],
    ],
  };
}

/** Null for a page without the form. */
export function parseMessageForm(html: string): MessageForm | null {
  const $ = load(html);
  const form = $('form[name="REPLIER"][method="post" i]').first();
  const field = (selector: string) => fieldOf(form.find(selector).first());
  const action = form.attr('action');
  const recipient = field('input[name="entered_name"]');
  const subject = field('input[name="msg_title"]');
  const message = field('textarea[name="Post"]');
  const submit = buttonOf(form, 'submit');
  if (!action || !recipient || !subject || !message || !submit) return null;
  // Members with an address book also get a list of it, in which one choice stands for the name.
  const contacts = form.find('select[name="from_contact"]').first();
  const options = contacts.find('option').toArray();
  const typedName = options.find((option) => !/^\d+$/.test($(option).attr('value') ?? ''));
  const chosen = options.find((option) => option !== typedName && $(option).is('[selected]'));
  const copy = form.find(`input[name="${KEEP_COPY}"]`).first();
  return {
    action,
    fields: [
      ...defaultsOf($, form).filter(([name]) => name !== KEEP_COPY),
      ...(contacts.length > 0
        ? [['from_contact', (typedName && $(typedName).attr('value')) ?? '-'] as [string, string]]
        : []),
    ],
    submit,
    recipient: {
      ...recipient,
      value: recipient.value || (chosen ? cleanText($(chosen).text()) : ''),
    },
    subject,
    message,
    keepCopy: copy.length > 0 ? [KEEP_COPY, copy.attr('value') ?? 'on'] : null,
    ...editorToolsOf($, form, html),
  };
}
