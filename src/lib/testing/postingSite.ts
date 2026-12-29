import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';
import { errorPage, TOPIC_ID } from './moderationSite';

export const FORUM_ID = 28;
export const POST_ID = 990000150;
export const NEW_POST_ID = 990000158;
const FORMS = 'https://forum.ge/?act=Post';
export const REPLY_LINK = `${FORMS}&CODE=02&f=${FORUM_ID}&t=${TOPIC_ID}`;
export const QUOTE_LINK = `${FORMS}&CODE=06&f=${FORUM_ID}&t=${TOPIC_ID}&p=${POST_ID}`;
export const NEW_TOPIC_LINK = `${FORMS}&CODE=00&f=${FORUM_ID}`;
export const EMOTICONS_LINK = 'https://forum.ge/index.php?act=legends&CODE=emoticons&s=';
export const SEND_URL = 'https://forum.ge/?';

export const replyFormPage = () => fixture('member/reply-form.html');
export const quoteFormPage = () => fixture('member/quote-form.html');
export const newTopicFormPage = () => fixture('member/new-topic-form.html');
export const previewPage = () => fixture('member/post-preview.html');
export const sentPage = () => fixture('member/post-sent.html');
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

type Answer = string | { status?: number; headers?: Record<string, string>; html: string } | Error;

export interface PostingRequest {
  url: string;
  method: string;
  body: string | null;
  redirect: string | undefined;
}

/** Stands in for forum.ge's posting. Every answer can be replaced. */
export function installPostingSite() {
  const site = {
    forms: {
      [REPLY_LINK]: replyFormPage(),
      [QUOTE_LINK]: quoteFormPage(),
      [NEW_TOPIC_LINK]: newTopicFormPage(),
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
    fields: () => site.sent().map(({ body }) => [...new URLSearchParams(body ?? '')]),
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
    if (url.includes('view=findpost')) {
      const location = `https://forum.ge/?showtopic=${TOPIC_ID}&st=0&#entry${NEW_POST_ID}`;
      return { status: 302, headers: { location }, html: '' };
    }
    if (url.startsWith(`https://forum.ge/?showtopic=${TOPIC_ID}&`)) return site.topic;
    if (url.startsWith(`https://forum.ge/?showforum=${FORUM_ID}&`)) {
      return fixture('member/forum.html');
    }
    throw new Error(`Unexpected request: ${url}`);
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
