import fs from 'node:fs';
import https from 'node:https';

import { Networking } from 'react-native';

import { addTag, addYoutube } from '@/lib/bbcode';
import { encodeFormData, installDeviceFormData } from '@/lib/testing/deviceFormData';

import { signIn, signOut, type Credentials } from '../auth';
import { fetchPostOffset, fetchTopic } from '../index';
import { memberSession } from '../memberSession';
import { draftProblem, fetchPostingForm, fetchPreview, sendPost } from '../posting';
import { fetchSubscriptions, unsubscribe } from '../subscriptions';
import { lastPageOffset } from '../urls';

// Writes to the real forum, so it needs more than the other live tests: the topic, and what to do
// there ("preview" or "post"). Only ever name a topic whose readers expect test posts.
const accountFile = process.env.LIVE_ACCOUNT;
const topicId = Number(process.env.LIVE_POST_TOPIC);
const action = process.env.LIVE_POST_ACTION;
const enabled =
  process.env.LIVE === '1' &&
  !process.env.CI &&
  accountFile &&
  topicId > 0 &&
  (action === 'preview' || action === 'post');
// Posts a reply with a picture and a subscription, which it ends again, in place of the plain
// reply. Needs the action "post".
const withPicture = process.env.LIVE_POST_ATTACHMENT === '1';
// Adds a line to this post of the account's in the topic, in place of the others, while the forum
// still allows it. Needs the action "post".
const editedPost = Number(process.env.LIVE_POST_EDIT ?? 0);
// Leaves this YouTube video alone in the post, in place of the added line.
const editVideo = process.env.LIVE_POST_EDIT_VIDEO;
const posts = enabled && action === 'post';
const live = enabled && !withPicture && !editedPost ? test : test.skip;
const liveWithPicture = posts && withPicture && !editedPost ? test : test.skip;
const liveEdit = posts && editedPost > 0 ? test : test.skip;
// A folder outside the repository for the forum's answers.
const recordTo = process.env.LIVE_RECORD;

const PAUSE_MS = 6500;
// The pauses alone outlast the app's limit.
const SIGN_OUT_LIMIT_MS = 60_000;
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const VIDEO = 'https://youtu.be/jNQXAC9IVRw';

const cookies = new Map<string, string>();
const seen: string[] = [];
let lastRequest = 0;

function keepCookies(lines: string[] = []) {
  for (const line of lines) {
    const [, name, value] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
    const expires = /;\s*expires=([^;]+)/i.exec(line)?.[1];
    if (!name) continue;
    if (expires && Date.parse(expires) < Date.now()) cookies.delete(name);
    else cookies.set(name, value);
  }
}

const withoutIds = (url: string) => url.replace(/\b(s|showuser)=\w+/g, '$1=…');

// Like Android's: keeps the cookies of every answer, and refuses a redirect unless told not to.
async function nodeFetch(url: string, init: RequestInit) {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, lastRequest + PAUSE_MS - Date.now())));
  lastRequest = Date.now();
  const form = init.body as string | FormData | undefined;
  const multipart = form && typeof form !== 'string' ? await encodeFormData(form) : null;
  const body = multipart?.body ?? (form as string | undefined);
  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    ...(init.headers as Record<string, string>),
    ...(cookies.size ? { Cookie: [...cookies].map((pair) => pair.join('=')).join('; ') } : {}),
    ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }),
    ...(multipart
      ? { 'Content-Type': `multipart/form-data; boundary=${multipart.boundary}` }
      : {}),
  };
  return new Promise((resolve, reject) => {
    const request = https.request(url, { method: init.method ?? 'GET', headers }, (response) => {
      const status = response.statusCode ?? 0;
      const location = response.headers.location ?? null;
      seen.push(
        `${init.method ?? 'GET'} ${withoutIds(new URL(url).search)} ${status} ${withoutIds(location ?? '')}`,
      );
      keepCookies(response.headers['set-cookie']);
      if (status >= 300 && status < 400 && init.redirect !== 'manual') {
        response.resume();
        reject(new Error("Redirect is not allowed when redirect mode is 'error'"));
        return;
      }
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (recordTo && !/act=Login/.test(url)) {
          const file = `${recordTo}/${action}-${seen.length}-${init.method ?? 'GET'}.html`;
          fs.writeFileSync(file, `<!-- ${status} ${location} -->\n${text}`, { mode: 0o600 });
        }
        resolve({
          ok: status >= 200 && status < 300,
          status,
          url,
          headers: new Map(Object.entries(response.headers)),
          text: async () => text,
        });
      });
    });
    request.on('error', reject);
    init.signal?.addEventListener('abort', () => request.destroy(new Error('aborted')));
    request.end(body);
  });
}

const realFetch = globalThis.fetch;
const realFormData = globalThis.FormData;
beforeAll(() => {
  installDeviceFormData();
  globalThis.fetch = nodeFetch as unknown as typeof fetch;
  jest.spyOn(Networking, 'clearCookies').mockImplementation((callback) => {
    cookies.clear();
    callback(true);
  });
});
afterAll(() => {
  globalThis.fetch = realFetch;
  globalThis.FormData = realFormData;
});

function writeText(): string {
  const words = 'სატესტო პოსტი';
  const bold = addTag(words, { start: 0, end: 'სატესტო'.length }, 'B').text;
  const text = `${bold}\n`;
  return addYoutube(text, { start: text.length, end: text.length }, VIDEO).text;
}

async function fetchLastPage() {
  const first = await fetchTopic(topicId);
  const { totalItems, perPage } = first.pagination;
  const offset = lastPageOffset(totalItems, perPage);
  return offset === 0 ? first : fetchTopic(topicId, { offset });
}

const EXPECTED_BODY = [
  {
    type: 'paragraph',
    children: [
      { type: 'text', text: 'სატესტო', marks: { bold: true } },
      { type: 'text', text: ' პოსტი' },
    ],
  },
  expect.objectContaining({ type: 'embed', provider: 'youtube', videoId: 'jNQXAC9IVRw' }),
];

// Compares to booleans, so that no failure message names the account.
live(
  'previews or posts a reply in the topic that was named',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const { replyUrl, topic } = await fetchLastPage();
      expect(topic.id).toBe(topicId);
      const form = await fetchPostingForm(replyUrl ?? '');
      const draft = { title: '', description: '', quote: null, text: writeText() };
      expect(draftProblem(form, draft)).toBeNull();
      const posting = { link: replyUrl ?? '', form, draft };
      if (action === 'preview') {
        expect(await fetchPreview(posting)).toEqual({ kind: 'preview', body: EXPECTED_BODY });
      } else {
        const result = await sendPost(posting);
        console.log(result);
        // Read whatever the answer was: it is the topic that tells.
        const page = await fetchLastPage();
        const last = page.posts[page.posts.length - 1];
        console.log(`Last page at ${page.pagination.offset}, post number ${last.number}`);
        expect(last.author.id === memberSession.store.get()?.id).toBe(true);
        expect(last.body).toEqual(EXPECTED_BODY);
        expect(result).toMatchObject({ kind: 'posted', topicId });
      }
    } finally {
      console.log(seen.join('\n'));
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
  },
  180_000,
);

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const PICTURE_TEXT = 'სატესტო პოსტი: აპლიკაციიდან მიმაგრებული სურათი';

liveWithPicture(
  'posts a reply with a picture in the topic that was named, and subscribes to it',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const { replyUrl, topic } = await fetchLastPage();
      expect(topic.id).toBe(topicId);
      const form = await fetchPostingForm(replyUrl ?? '');
      expect(form.attachment).not.toBeNull();
      const file = {
        name: 'pixel.png',
        type: 'image/png',
        bytes: new Uint8Array(Buffer.from(PIXEL, 'base64')),
      };
      // The forum refuses a post of fewer than 30 characters.
      const draft = { title: '', description: '', quote: null, text: PICTURE_TEXT };
      const result = await sendPost({ link: replyUrl ?? '', form, draft, file, subscribe: true });
      console.log(result);
      // Before anything else can fail, so that the account is left as it was.
      const list = await fetchSubscriptions();
      const subscription = list.topics.find(({ id }) => id === topicId);
      const ended = subscription && (await unsubscribe(list.form, subscription.subscriptionId));
      const page = await fetchLastPage();
      const last = page.posts[page.posts.length - 1];
      // How the forum shows the picture was never seen, so it is read here by eye.
      console.log(JSON.stringify(last.body, null, 2));
      expect(last.author.id === memberSession.store.get()?.id).toBe(true);
      expect(ended).toEqual({ kind: 'unsubscribed' });
      expect(JSON.stringify(last.body)).toContain(PICTURE_TEXT);
      expect(result).toMatchObject({ kind: 'posted', topicId });
    } finally {
      console.log(seen.join('\n'));
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
  },
  180_000,
);

liveEdit(
  'changes the post that was named',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const offset = await fetchPostOffset(topicId, editedPost);
      const readPost = async () =>
        (await fetchTopic(topicId, { offset })).posts.find(({ id }) => id === editedPost);
      const link = (await readPost())?.editUrl ?? '';
      expect(link).not.toBe('');
      const form = await fetchPostingForm(link);
      const line = `სატესტო ჩასწორება ${Date.now()}`;
      const text = editVideo
        ? addYoutube('', { start: 0, end: 0 }, editVideo).text
        : `${form.message.value}\n${line}`;
      const draft = { title: '', description: '', quote: null, text };
      const result = await sendPost({ link, form, draft });
      console.log(result);
      const body = (await readPost())?.body;
      console.log(JSON.stringify(body));
      if (editVideo) expect(body).toEqual([expect.objectContaining({ type: 'embed' })]);
      else expect(JSON.stringify(body)).toContain(line);
      expect(result).toMatchObject({ kind: 'posted', topicId, postId: editedPost });
    } finally {
      console.log(seen.join('\n'));
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
  },
  180_000,
);
