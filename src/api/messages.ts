import {
  ForumError,
  type FormField,
  type MessageFolder,
  type MessageForm,
  type MessageList,
  type PrivateMessage,
} from '@/models/types';
import { detectErrorPage, unrecognisedPage } from '@/parsers/errorPage';
import { parseRefreshTarget } from '@/parsers/html';
import {
  parseContactForm,
  parseMessage,
  parseMessageForm,
  parseMessageList,
} from '@/parsers/messages';
import { parsePostingProblem } from '@/parsers/posting';

import { contactPage, messageTarget } from './actionUrl';
import { encodeForm, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPage, fetchUnfollowed, sendForm, type PageAnswer } from './client';
import { pressedForm } from './formBody';
import { memberSession } from './memberSession';
import { homeUrl } from './urls';

// robots.txt closes act=Msg to crawlers. Only this module requests it, and only for a member who
// opened a list, a message or a form, or pressed Send, Delete or "Add to contacts", as their browser
// would.
const MESSENGER_URL = 'https://forum.ge/?act=Msg';

export const NEW_MESSAGE_LINK = `${MESSENGER_URL}&CODE=04`;

/** What the member has written. */
export interface MessageDraft {
  recipient: string;
  subject: string;
  text: string;
}

export interface OutgoingMessage {
  form: MessageForm;
  draft: MessageDraft;
}

export type SendResult =
  | { kind: 'sent' }
  /** Perhaps sent: only the list of sent messages can tell. */
  | { kind: 'unsure' }
  /** The forum said no. The message is its own, if it gave one. */
  | { kind: 'refused'; message: string | null }
  | Unfinished;

const FAILED = { kind: 'failed' } as const;
const UNSURE = { kind: 'unsure' } as const;

const MESSENGER = /[?&]act=Msg(?:&|$)/;
const CONTACTS = /[?&]act=Msg&CODE=02(?:&|$)/;

const valueOf = (fields: FormField[], name: string) =>
  fields.find(([field]) => field === name)?.[1];

async function load(url: string, signal?: AbortSignal): Promise<string> {
  const readSession = memberSession.observe();
  try {
    const html = await fetchPage(url, signal);
    // Before the dates are parsed, which depend on the member's time zone.
    await readSession(html);
    return html;
  } catch (error) {
    if (!(error instanceof ForumError)) throw error;
    // Without the address, so that neither the browser check nor "Open in browser" goes there.
    throw new ForumError(error.kind, error.message, null, error.afterVerification);
  }
}

/** Listing the received messages makes the forum count none of them as new any more. */
export async function fetchMessageList(
  folder: MessageFolder,
  offset = 0,
  signal?: AbortSignal,
): Promise<MessageList> {
  const position = offset > 0 ? `&st=${offset}` : '';
  const url = `${MESSENGER_URL}&CODE=01&VID=${folder}${position}`;
  return parseMessageList(await load(url, signal), folder, offset);
}

/** Takes the forum's own link. Opening a message marks it as read. */
export async function fetchMessage(link: string, signal?: AbortSignal): Promise<PrivateMessage> {
  const target = messageTarget(link);
  if (target?.kind !== 'read') throw new ForumError('not_found', 'Not a link to a message');
  return parseMessage(await load(target.url, signal), target.messageId, target.folder);
}

/** Whether the form sends a message to the forum, and only that. */
function isSendable({ action, fields }: MessageForm): boolean {
  return (
    forumAddress(action) !== null &&
    valueOf(fields, 'act') === 'Msg' &&
    valueOf(fields, 'CODE') === '04' &&
    valueOf(fields, 'MODE') === '01'
  );
}

/** Takes the forum's own link to the form. Opening it sends nothing. */
export async function fetchMessageForm(link: string, signal?: AbortSignal): Promise<MessageForm> {
  const target = messageTarget(link);
  if (!target || target.kind === 'read' || target.kind === 'delete') {
    throw new ForumError('not_found', 'Not a link to a message form');
  }
  const html = await load(target.url, signal);
  const form = parseMessageForm(html);
  if (!form || !isSendable(form)) throw unrecognisedPage(html, 'message form');
  return form;
}

export function messageProblem({
  recipient,
  subject,
  text,
}: MessageDraft): 'recipientNeeded' | 'subjectNeeded' | 'empty' | null {
  if (!recipient.trim()) return 'recipientNeeded';
  if (!subject.trim()) return 'subjectNeeded';
  return text.trim() ? null : 'empty';
}

function messageBody({ form, draft }: OutgoingMessage): string {
  const written: FormField[] = [
    [form.recipient.name, draft.recipient.trim()],
    [form.subject.name, draft.subject.trim()],
    [form.message.name, draft.text],
  ];
  // The forum keeps no copy unless asked to, and then nothing could tell whether it was sent.
  const fields = form.keepCopy ? [...form.fields, form.keepCopy] : form.fields;
  return pressedForm(fields, written, form.submit);
}

/** Only an answer that leads back to the messenger means that the forum took the message. */
function outcomeOf({ redirect, html }: PageAnswer): SendResult {
  const target = redirect ?? parseRefreshTarget(html);
  if (target !== null) {
    return MESSENGER.test(forumAddress(target) ?? '') ? { kind: 'sent' } : UNSURE;
  }
  const message = detectErrorPage(html)?.message ?? parsePostingProblem(html);
  return message || parseMessageForm(html) ? { kind: 'refused', message } : UNSURE;
}

let busy = false;

/** Reaches another member, so it is never repeated here. Fails while another one is under way. */
export async function sendMessage(outgoing: OutgoingMessage): Promise<SendResult> {
  const { form, draft } = outgoing;
  const url = forumAddress(form.action);
  if (busy || !url || !isSendable(form)) return FAILED;
  if (!memberSession.store.get() || messageProblem(draft)) return FAILED;
  busy = true;
  try {
    const readSession = memberSession.observe();
    const answer = await sendForm(url, messageBody(outgoing));
    await readSession(answer.html);
    return outcomeOf(answer);
  } catch (error) {
    // Never the form's address: the browser check would open it.
    const result = unfinished(error, homeUrl());
    // A browser check comes before the forum. Anything else may come after it took the message.
    return result.kind === 'blocked' ? result : UNSURE;
  } finally {
    busy = false;
  }
}

type Refused = { kind: 'refused'; message: string };
export type DeleteResult = { kind: 'deleted' } | Refused | Unfinished;
export type AddContactResult = { kind: 'added' } | Refused | Unfinished;

function refusalOf(html: string): Refused | typeof FAILED {
  const message = detectErrorPage(html)?.message;
  return message ? { kind: 'refused', message } : FAILED;
}

const deleting = new Set<number>();

/** Cannot be undone, so it is never repeated here. Fails while the same one is under way. */
export async function deleteMessage({
  id,
  deleteUrl,
}: Pick<PrivateMessage, 'id' | 'deleteUrl'>): Promise<DeleteResult> {
  const target = messageTarget(deleteUrl ?? '');
  if (target?.kind !== 'delete' || target.messageId !== id) return FAILED;
  if (deleting.has(id) || !memberSession.store.get()) return FAILED;
  deleting.add(id);
  try {
    const readSession = memberSession.observe();
    const { redirect, html } = await fetchUnfollowed(target.url);
    await readSession(html);
    const leadsTo = redirect ?? parseRefreshTarget(html);
    if (leadsTo !== null) {
      return MESSENGER.test(forumAddress(leadsTo) ?? '') ? { kind: 'deleted' } : FAILED;
    }
    return refusalOf(html);
  } catch (error) {
    // Never the link itself: the browser check would open it and so follow it.
    return unfinished(error, homeUrl());
  } finally {
    deleting.delete(id);
  }
}

/** Takes the forum's own link to the form, and sends the form as the forum filled it in. */
export async function addContact(link: string): Promise<AddContactResult> {
  const page = contactPage(link);
  if (!page || !memberSession.store.get()) return FAILED;
  try {
    const formPage = await load(page);
    const form = parseContactForm(formPage);
    if (!form) return refusalOf(formPage);
    const { fields } = form;
    const url = forumAddress(form.action);
    const isAdding = valueOf(fields, 'act') === 'Msg' && valueOf(fields, 'CODE') === '09';
    if (!url || !isAdding || !valueOf(fields, 'mem_name')?.trim()) return FAILED;

    const readSession = memberSession.observe();
    const { redirect, html } = await sendForm(url, encodeForm(fields));
    await readSession(html);
    // The forum was never seen to answer this. IPB 1.3 leads back to the list of contacts.
    const target = redirect ?? parseRefreshTarget(html);
    const isAdded =
      target === null
        ? !detectErrorPage(html) && parseContactForm(html) !== null
        : CONTACTS.test(forumAddress(target) ?? '');
    return isAdded ? { kind: 'added' } : refusalOf(html);
  } catch (error) {
    return unfinished(error, homeUrl());
  }
}
