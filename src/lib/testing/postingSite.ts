import { fixture } from '../../../fixtures/load';
import { encodeFormData, installDeviceFormData } from './deviceFormData';
import { CHALLENGE_ANSWER } from './forumAccount';
import { errorPage, TOPIC_ID } from './moderationSite';

export const FORUM_ID = 28;
export const POST_ID = 990000150;
export const NEW_POST_ID = 990000158;
const TOPIC_PAGE = /^https:\/\/forum\.ge\/\?showtopic=(\d+)&/;
const FORMS = 'https://forum.ge/?act=Post';
export const REPLY_LINK = `${FORMS}&CODE=02&f=${FORUM_ID}&t=${TOPIC_ID}`;
export const QUOTE_LINK = `${FORMS}&CODE=06&f=${FORUM_ID}&t=${TOPIC_ID}&p=${POST_ID}`;
export const NEW_TOPIC_LINK = `${FORMS}&CODE=00&f=${FORUM_ID}`;
export const OWN_TOPIC_ID = 900000471;
export const OWN_POST_ID = 990000148;
const OWN_POST = `f=${FORUM_ID}&t=${OWN_TOPIC_ID}&p=${OWN_POST_ID}`;
export const EDIT_LINK = `${FORMS}&CODE=08&${OWN_POST}&st=2865`;
export const EMOTICONS_LINK = 'https://forum.ge/index.php?act=legends&CODE=emoticons&s=';
export const SEND_URL = 'https://forum.ge/?';

export const replyFormPage = () => fixture('member/reply-form.html');
export const quoteFormPage = () => fixture('member/quote-form.html');
export const newTopicFormPage = () => fixture('member/new-topic-form.html');
export const editFormPage = () => fixture('member/edit-form.html');
/** A topic whose last post the member may still change. */
export const ownPostPage = () => fixture('member/topic-own-post.html');
export const previewPage = () => fixture('member/post-preview.html');
export const sentPage = () => fixture('member/post-sent.html');
// The forum was never seen to answer a change. This is its answer to a reply.
export const editedPage = () =>
  sentPage().replace(
    /showtopic=.*(?='>)/,
    `showtopic=${OWN_TOPIC_ID}&st=2865&#entry${OWN_POST_ID}`,
  );
export const closedTopicError = () => fixture('member/topic-closed-error.html');
export const emoticonsPage = () => fixture('member/emoticons.html');
export const openTopicPage = () => fixture('member/topic-poll.html');

/** As the forum serves a closed topic: a picture stands in place of the reply link. */
export const closedTopicPage = () =>
  openTopicPage().replace(
    /<a href='[^']*CODE=02[^']*'>[^<]*<\/a>/g,
    "<img src='style_images/1/t_closed.gif' border='0'  alt='Closed Topic' />",
  );

// Written after IPB 1.3's texts. The forum was never seen to answer either of these two.
export const floodPage = (seconds = 30) =>
  errorPage(
    `Flood control is enabled on this board, please wait ${seconds} seconds before replying or posting a new topic`,
  );
export const formAgainPage = (message: string) =>
  replyFormPage().replace(
    /(?=<script language="javascript1.2")/,
    `<div class="tableborder">
  <div class="pformstrip">The following errors were found</div>
  <div class="row1" style="padding:6px"><span class='postcolor'>${message}</span></div>
</div>
<br />
`,
  );

/** A form of a section that takes no files. */
export const withoutFileField = (page: string) => page.replace(/<input[^>]*type='file'[^>]*>/, '');

export const withoutSubscribeBox = (page: string) =>
  page.replace(/<input[^>]*name='enabletrack'[^>]*>/, '');

type Answer = string | { status?: number; headers?: Record<string, string>; html: string } | Error;

export interface PostingRequest {
  url: string;
  method: string;
  body: string | null;
  redirect: string | undefined;
  /** For a form that was sent with a file, in place of `body`. */
  multipart?: { fields: [string, string][]; file: SentFile; headers: Record<string, string> };
}

interface SentFile {
  field: string;
  name: string;
  type: string;
  bytes: number[];
}

async function readMultipart(form: FormData): Promise<{ fields: [string, string][]; file: SentFile }> {
  const { body, boundary } = await encodeFormData(form);
  const parts = Buffer.from(body).toString('latin1').split(`--${boundary}`).slice(1, -1);
  const read = parts.map((part) => {
    const [head, ...rest] = part.slice(2, -2).split('\r\n\r\n');
    const [, field, name] = /name="([^"]*)"(?:; filename="([^"]*)")?/.exec(head) ?? [];
    const type = /content-type: (.*)/.exec(head)?.[1] ?? '';
    return { field, name, type, content: Buffer.from(rest.join('\r\n\r\n'), 'latin1') };
  });
  const [file, ...others] = read.filter(({ name }) => name !== undefined);
  if (!file || others.length > 0) throw new Error('Not exactly one file');
  const { content, ...described } = file;
  return {
    fields: read
      .filter(({ name }) => name === undefined)
      .map((part) => [part.field, part.content.toString('utf8')]),
    file: { ...described, bytes: [...content] },
  };
}

/** Stands in for forum.ge's posting. Every answer can be replaced. */
export function installPostingSite() {
  installDeviceFormData();
  const site = {
    forms: {
      [REPLY_LINK]: replyFormPage(),
      [QUOTE_LINK]: quoteFormPage(),
      [NEW_TOPIC_LINK]: newTopicFormPage(),
      [EDIT_LINK]: editFormPage(),
    } as Record<string, Answer>,
    emoticons: emoticonsPage() as Answer,
    topic: openTopicPage(),
    answer: sentPage() as Answer,
    preview: previewPage() as Answer,
    // Forms that are sent are answered only once this resolves.
    gate: Promise.resolve(),
    challenge: null as ((request: PostingRequest) => boolean) | null,
    requests: [] as PostingRequest[],
    log: () => site.requests.map(({ method, url }) => `${method} ${url}`),
    sent: () => site.requests.filter(({ method }) => method === 'POST'),
    /** The fields of every form that was sent. */
    fields: () => 
      site
        .sent()
        .map(({ body, multipart }) => multipart?.fields ?? [...new URLSearchParams(body ?? '')]),
  };
  const answerTo = async (request: PostingRequest): Promise<Answer> => {
    const { url, method, body } = request;
    if (site.challenge?.(request)) return CHALLENGE_ANSWER;
    if (method === 'POST') {
      await site.gate;
      return new URLSearchParams(body ?? '').has('preview') ? site.preview : site.answer;
    }
    if (site.forms[url]) return site.forms[url];
    if (url === EMOTICONS_LINK) return site.emoticons;
    const [, foundTopic, foundPost] = /showtopic=(\d+)&view=findpost&p=(\d+)/.exec(url) ?? [];
    if (foundPost) {
      const location = `https://forum.ge/?showtopic=${foundTopic}&st=0&#entry${foundPost}`;
      return { status: 302, headers: { location }, html: '' };
    }
    if ([TOPIC_ID, OWN_TOPIC_ID].includes(Number(TOPIC_PAGE.exec(url)?.[1]))) return site.topic;
    if (url.startsWith(`https://forum.ge/?showforum=${FORUM_ID}&`)) {
      return fixture('member/forum.html');
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const fake = async (
    url: string,
    init: {
      method?: string;
      body?: string | FormData;
      headers?: Record<string, string>;
      redirect?: string;
    } = {},
  ) => {
    const { method = 'GET', body = null, headers: sentHeaders = {}, redirect } = init;
    const request: PostingRequest = { url, method, body: null, redirect };
    if (body === null || typeof body === 'string') request.body = body;
    else request.multipart = { ...(await readMultipart(body)), headers: sentHeaders };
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
