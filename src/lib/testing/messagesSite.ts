import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';
import { AUTHOR, errorPage } from './moderationSite';

// The messages in the fixtures. The first two received ones are unread.
export const MESSAGE_ID = 970000001;
export const OTHER_MESSAGE_ID = 970000002;
export const READ_MESSAGE_ID = 970000003;
export const SENT_MESSAGE_ID = 970000101;

const MESSENGER = 'https://forum.ge/?act=Msg';
export const INBOX_URL = `${MESSENGER}&CODE=01&VID=in`;
export const SENT_URL = `${MESSENGER}&CODE=01&VID=sent`;
export const NEW_LINK = `${MESSENGER}&CODE=04`;
export const TO_AUTHOR_LINK = `${NEW_LINK}&MID=${AUTHOR.id}`;
export const messageLink = (id = MESSAGE_ID, folder = 'in') =>
  `${MESSENGER}&CODE=03&VID=${folder}&MSID=${id}`;
export const REPLY_MESSAGE_LINK = `https://forum.ge/?CODE=04&act=Msg&MID=${AUTHOR.id}&MSID=${MESSAGE_ID}`;
export const DELETE_LINK = `https://forum.ge/?CODE=05&act=Msg&MSID=${MESSAGE_ID}&VID=in`;
export const CONTACTS_URL = `${MESSENGER}&CODE=02`;
export const contactLink = (id = AUTHOR.id) => `${CONTACTS_URL}&MID=${id}`;
export const SEND_MESSAGE_URL = 'https://forum.ge/?';

export const inboxPage = () => fixture('member/messages-inbox.html');
export const sentFolderPage = () => fixture('member/messages-sent.html');
export const emptyFolderPage = () => fixture('member/messages-empty.html');
export const messagePage = () => fixture('member/message.html');
export const replyMessagePage = () => fixture('member/message-reply-form.html');
export const messageSentPage = () => fixture('member/message-sent.html');
/** The form with the recipient filled in, as a profile's link opens it. */
export const messageFormPage = () => fixture('member/message-form.html');
export const blankFormPage = () => messageFormPage().replace("value='user592'", "value=''");

/** The contacts, with the form for adding one filled in as a profile's link opens it. */
export const contactsPage = () => fixture('member/contacts-add.html');

/** A folder with more than one page. The pager is the one of the forum's other lists. */
export const pagedInbox = (page: number) =>
  inboxPage().replace(
    /(?=<form[^>]*mutliact)/,
    `<div><a href="javascript:multi_page_jump('${INBOX_URL}',7,3);">3</a>&nbsp;<b>[${page}]</b></div>`,
  );

// Written after IPB 1.3's texts. The forum was never seen to refuse a message.
export const UNKNOWN_MEMBER = 'There is no member with such a name';
export const refusedPage = (message = UNKNOWN_MEMBER) => errorPage(message);

type Answer = string | { status?: number; headers?: Record<string, string>; html: string } | Error;

export interface MessagesRequest {
  url: string;
  method: string;
  body: string | null;
  redirect: string | undefined;
}

export const redirectTo = (location: string): Answer => ({
  status: 302,
  headers: { location },
  html: '',
});

/** Stands in for forum.ge's messenger. Every answer can be replaced. */
export function installMessagesSite() {
  const site = {
    pages: {
      [INBOX_URL]: inboxPage(),
      [SENT_URL]: sentFolderPage(),
      [messageLink()]: messagePage(),
      [NEW_LINK]: blankFormPage(),
      [TO_AUTHOR_LINK]: messageFormPage(),
      [REPLY_MESSAGE_LINK]: replyMessagePage(),
      [DELETE_LINK]: redirectTo(INBOX_URL),
      [contactLink()]: contactsPage(),
    } as Record<string, Answer>,
    answer: messageSentPage() as Answer,
    // What is sent or deleted is answered only once this resolves.
    gate: Promise.resolve(),
    challenge: null as ((request: MessagesRequest) => boolean) | null,
    requests: [] as MessagesRequest[],
    log: () => site.requests.map(({ method, url }) => `${method} ${url}`),
    sent: () => site.requests.filter(({ method }) => method === 'POST'),
    deletions: () => site.requests.filter(({ url }) => url.includes('CODE=05')),
    /** The fields of every form that was sent. */
    fields: () => site.sent().map(({ body }) => [...new URLSearchParams(body ?? '')]),
  };
  const answerTo = async (request: MessagesRequest): Promise<Answer> => {
    const { url, method } = request;
    if (site.challenge?.(request)) return CHALLENGE_ANSWER;
    if (method === 'POST' || url.includes('CODE=05')) await site.gate;
    const answer = method === 'POST' ? site.answer : site.pages[url];
    if (answer === undefined) throw new Error(`Unexpected request: ${url}`);
    return answer;
  };
  const fake = async (
    url: string,
    init: { method?: string; body?: string; redirect?: string } = {},
  ) => {
    const { method = 'GET', body = null, redirect } = init;
    const request = { url, method, body, redirect };
    site.requests.push(request);
    const answer = await answerTo(request);
    if (answer instanceof Error) throw answer;
    const { status = 200, headers = {}, html } =
      typeof answer === 'string' ? { html: answer } : answer;
    return {
      ok: status === 200,
      status,
      url,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => html,
    };
  };
  globalThis.fetch = fake as unknown as typeof fetch;
  return site;
}
