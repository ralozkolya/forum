import {
  ForumError,
  type BlockNode,
  type Emoticon,
  type FormField,
  type PostingField,
  type PostingForm,
} from '@/models/types';
import { detectErrorPage, parseFlood, unrecognisedPage } from '@/parsers/errorPage';
import { parseRefreshTarget, queryId } from '@/parsers/html';
import {
  parseEmoticons,
  parsePostingForm,
  parsePostingProblem,
  parsePreview,
} from '@/parsers/posting';

import { emoticonsPage, postingTarget, type PostingTarget } from './actionUrl';
import { encodeForm, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPage, sendForm, type PageAnswer } from './client';
import { multipartForm, pressedFields, type UploadedFile } from './formBody';
import { memberSession } from './memberSession';
import { homeUrl, parseForumLink } from './urls';

// robots.txt closes act=Post to crawlers. Only this module requests it, and only for a member who
// opened the form, pressed Preview or pressed Post, as their browser would.

/** What the member has written. Null for what the form does not ask for. */
export interface Draft {
  title: string;
  description: string;
  quote: string | null;
  text: string;
}

export interface Posting {
  /** The forum's link that led to the form. */
  link: string;
  form: PostingForm;
  draft: Draft;
  /** Goes only with the post: the forum's preview takes no file. */
  file?: UploadedFile | null;
  /** Whether the post also subscribes the member to the topic. */
  subscribe?: boolean;
}

/** The forum said no. The message is its own, if it gave one. */
export type Refusal = { kind: 'refused'; message: string | null } | { kind: 'flood'; seconds: number };
export type PostResult =
  | { kind: 'posted'; topicId: number; offset: number | null; postId: number | null }
  /** Perhaps posted: only the topic can tell. */
  | { kind: 'unsure' }
  | Refusal
  | Unfinished;
export type PreviewResult = { kind: 'preview'; body: BlockNode[] } | Refusal | Unfinished;

const FAILED = { kind: 'failed' } as const;
const UNSURE = { kind: 'unsure' } as const;

const EMOTICONS_URL = 'https://forum.ge/index.php?act=legends&CODE=emoticons';

const SUBMIT_CODES = { newTopic: '01', reply: '03', quote: '07', edit: '09' };

type Button = 'submit' | 'preview';

/** Whether the form sends to where the link said it would, and only that. */
function belongsTo(form: PostingForm, target: PostingTarget): boolean {
  const value = (name: string) => form.fields.find(([field]) => field === name)?.[1];
  return (
    forumAddress(form.action) !== null &&
    value('act') === 'Post' &&
    value('CODE') === SUBMIT_CODES[target.kind] &&
    value('f') === String(target.forumId) &&
    (target.kind === 'newTopic' || value('t') === String(target.topicId)) &&
    (!('postId' in target) || value('p') === String(target.postId))
  );
}

/** Takes the forum's own link to the form. Opening it posts nothing. */
export async function fetchPostingForm(link: string, signal?: AbortSignal): Promise<PostingForm> {
  const target = postingTarget(link);
  if (!target) throw new ForumError('not_found', 'Not a link to a posting form');
  try {
    const readSession = memberSession.observe();
    const html = await fetchPage(target.url, signal);
    await readSession(html);
    const form = parsePostingForm(html);
    if (!form || !belongsTo(form, target)) throw unrecognisedPage(html, 'posting form');
    return form;
  } catch (error) {
    if (!(error instanceof ForumError)) throw error;
    // Without the address, so that neither the browser check nor "Open in browser" goes to the form.
    throw new ForumError(error.kind, error.message, null, error.afterVerification);
  }
}

/** Takes the address that the form gives for the whole list. */
export async function fetchEmoticons(
  link: string | null,
  signal?: AbortSignal,
): Promise<Emoticon[]> {
  const html = await fetchPage(emoticonsPage(link ?? '') ?? EMOTICONS_URL, signal);
  const emoticons = parseEmoticons(html);
  if (emoticons.length === 0) throw unrecognisedPage(html, 'emoticons');
  return emoticons;
}

function postingBody(
  { form, draft, file, subscribe }: Posting,
  button: Button,
): string | FormData | null {
  const pressed = form[button];
  if (!pressed) return null;
  const input = (field: PostingField | null, text: string | null): FormField[] =>
    field ? [[field.name, text ?? field.value]] : [];
  const written = [
    ...input(form.title, draft.title.trim()),
    ...input(form.description, draft.description.trim()),
    ...input(form.message, draft.text),
    ...input(form.quote, draft.quote),
  ];
  if (button === 'preview') return encodeForm(pressedFields(form.fields, written, pressed));
  const boxes = subscribe && form.subscribe ? [form.subscribe.field] : [];
  const fields = pressedFields([...form.fields, ...boxes], written, pressed);
  if (!file) return encodeForm(fields);
  return form.attachment && multipartForm(fields, form.attachment.name, file);
}

export function draftProblem(form: PostingForm, draft: Draft): 'empty' | 'titleNeeded' | null {
  if (form.title && !draft.title.trim()) return 'titleNeeded';
  return draft.text.trim() ? null : 'empty';
}

function refusalOf(html: string): Refusal | null {
  const message = detectErrorPage(html)?.message ?? parsePostingProblem(html);
  const seconds = message && parseFlood(message)?.seconds;
  if (seconds) return { kind: 'flood', seconds };
  return message || parsePostingForm(html) ? { kind: 'refused', message } : null;
}

/** Only an answer that leads to the right topic means that the forum took the post. */
function outcomeOf({ redirect, html }: PageAnswer, target: PostingTarget): PostResult {
  const leadsTo = forumAddress(redirect ?? parseRefreshTarget(html) ?? '');
  if (!leadsTo) return refusalOf(html) ?? UNSURE;
  const link = parseForumLink(leadsTo);
  if (link?.kind !== 'topic') return UNSURE;
  if (target.kind !== 'newTopic' && link.id !== target.topicId) return UNSURE;
  // Not the link's own offset, which is that of a guest's pages.
  const offset = queryId(leadsTo, 'st');
  const postId = target.kind === 'edit' ? target.postId : link.postId;
  return { kind: 'posted', topicId: link.id, offset, postId };
}

let busy = false;

async function press<T>(
  posting: Posting,
  button: Button,
  readAnswer: (answer: PageAnswer, target: PostingTarget) => T,
  afterFailure: typeof FAILED | typeof UNSURE,
): Promise<T | Unfinished | typeof UNSURE> {
  const { link, form, draft } = posting;
  const target = postingTarget(link);
  const url = forumAddress(form.action);
  if (busy || !target || !url || !belongsTo(form, target)) return FAILED;
  if (!memberSession.store.get() || draftProblem(form, draft)) return FAILED;
  const body = postingBody(posting, button);
  if (body === null) return FAILED;
  busy = true;
  try {
    const readSession = memberSession.observe();
    const answer = await sendForm(url, body);
    await readSession(answer.html);
    return readAnswer(answer, target);
  } catch (error) {
    // Never the form's address: the browser check would open it.
    const result = unfinished(error, homeUrl());
    // A browser check comes before the forum. Anything else may have come after it took the post.
    return result.kind === 'blocked' ? result : afterFailure;
  } finally {
    busy = false;
  }
}

/** Posts for everyone to see, so it is never repeated here. Fails while another one is under way. */
export const sendPost = (posting: Posting): Promise<PostResult> =>
  press<PostResult>(posting, 'submit', outcomeOf, UNSURE);

/** Asks the forum to show the text as it would look. Posts nothing. */
export const fetchPreview = async (posting: Posting): Promise<PreviewResult> => {
  const result = await press<PreviewResult>(
    posting,
    'preview',
    ({ html }) => {
      const body = parsePreview(html);
      return body ? { kind: 'preview', body } : (refusalOf(html) ?? FAILED);
    },
    FAILED,
  );
  return result.kind === 'unsure' ? FAILED : result;
};
