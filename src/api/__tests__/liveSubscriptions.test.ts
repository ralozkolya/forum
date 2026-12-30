import fs from 'node:fs';
import https from 'node:https';

import { Networking } from 'react-native';

import { signIn, signOut, type Credentials } from '../auth';
import {
  fetchSubscriptions,
  subscribe,
  unsubscribe,
  unsubscribeFromSection,
} from '../subscriptions';

// Changes the account's subscriptions and changes them back, so it needs as much as the live test of
// messages does.
const accountFile = process.env.LIVE_ACCOUNT;
const enabled =
  process.env.LIVE === '1' &&
  !process.env.CI &&
  accountFile &&
  process.env.LIVE_MESSAGE_TO_SELF === '1';
const live = enabled ? test : test.skip;
// A folder outside the repository for the forum's answers.
const recordTo = process.env.LIVE_RECORD;

const PAUSE_MS = 6500;
// The pauses alone outlast the app's limit.
const SIGN_OUT_LIMIT_MS = 60_000;
const USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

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

const withoutIds = (url: string) => url.replace(/\b(s|showuser|MID|MSID)=\w+/g, '$1=…');

// Like Android's: keeps the cookies of every answer, and refuses a redirect unless told not to.
async function nodeFetch(url: string, init: RequestInit) {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, lastRequest + PAUSE_MS - Date.now())));
  lastRequest = Date.now();
  const body = init.body as string | undefined;
  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    ...(init.headers as Record<string, string>),
    ...(cookies.size ? { Cookie: [...cookies].map((pair) => pair.join('=')).join('; ') } : {}),
    ...(body === undefined ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }),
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
          const file = `${recordTo}/subscription-${seen.length}-${init.method ?? 'GET'}.html`;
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
beforeAll(() => {
  globalThis.fetch = nodeFetch as unknown as typeof fetch;
  jest.spyOn(Networking, 'clearCookies').mockImplementation((callback) => {
    cookies.clear();
    callback(true);
  });
});
afterAll(() => {
  globalThis.fetch = realFetch;
});

const TOPIC_ID = 35294504;
const SECTION_ID = 25;
const TRACK_LINK = `https://forum.ge/?act=Track&f=${SECTION_ID}&t=${TOPIC_ID}`;
const TRACK_SECTION_LINK = `https://forum.ge/?act=Track&f=${SECTION_ID}&type=forum`;

async function findTopic() {
  const { form, topics } = await fetchSubscriptions();
  console.log(`Subscriptions: ${topics.length}`);
  return { form, topic: topics.find(({ id }) => id === TOPIC_ID) };
}

async function findSection() {
  const { sections } = await fetchSubscriptions();
  console.log(`Section subscriptions: ${sections.length}`);
  return sections.find(({ id }) => id === SECTION_ID);
}

async function whileSignedIn(check: () => Promise<void>) {
  const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
  try {
    expect((await signIn(credentials)).kind).toBe('signedIn');
    await check();
  } finally {
    console.log(seen.join('\n'));
    expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
  }
}

live(
  'subscribes to a topic, finds it on the list and unsubscribes',
  () =>
    whileSignedIn(async () => {
      expect((await findTopic()).topic).toBeUndefined();
      expect(await subscribe(TRACK_LINK)).toEqual({ kind: 'subscribed' });
      const { form, topic } = await findTopic();
      expect(topic).toMatchObject({ id: TOPIC_ID, forumId: SECTION_ID });
      expect(topic?.lastPostAt).not.toBeNull();
      const again = await subscribe(TRACK_LINK);
      expect(await unsubscribe(form, topic?.subscriptionId ?? 0)).toEqual({ kind: 'unsubscribed' });
      expect(again).toEqual({ kind: 'already' });
      expect((await findTopic()).topic).toBeUndefined();
    }),
  180_000,
);

live(
  'subscribes to a section, finds it on the list and unsubscribes',
  () =>
    whileSignedIn(async () => {
      expect(await findSection()).toBeUndefined();
      expect(await subscribe(TRACK_SECTION_LINK)).toEqual({ kind: 'subscribed' });
      const section = await findSection();
      expect(section?.name).toBeTruthy();
      expect(section?.categoryName).toBeTruthy();
      const again = await subscribe(TRACK_SECTION_LINK);
      expect(await unsubscribeFromSection(section!)).toEqual({ kind: 'unsubscribed' });
      expect(again).toEqual({ kind: 'already' });
      expect(await findSection()).toBeUndefined();
    }),
  180_000,
);
