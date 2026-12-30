import fs from 'node:fs';
import https from 'node:https';

import { Networking } from 'react-native';

import { addEmoticon, addTag } from '@/lib/bbcode';

import { fetchProfile } from '..';
import { signIn, signOut, type Credentials } from '../auth';
import { memberSession } from '../memberSession';
import {
  addContact,
  deleteMessage,
  fetchMessage,
  fetchMessageForm,
  fetchMessageList,
  messageProblem,
  NEW_MESSAGE_LINK,
  sendMessage,
} from '../messages';

// Sends a real message and deletes it again, so it needs more than the other live tests. The
// recipient is always the signed-in account itself: no one else ever gets one.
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
          const file = `${recordTo}/message-${seen.length}-${init.method ?? 'GET'}.html`;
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

const BOLD = 'სატესტო';
const SUBJECT = 'სატესტო წერილი';

function writeText(): string {
  const words = `${BOLD} შეტყობინება`;
  const { text } = addTag(words, { start: 0, end: BOLD.length }, 'B');
  return addEmoticon(text, { start: text.length, end: text.length }, ':yes:').text;
}

const EXPECTED_BODY = [
  {
    type: 'paragraph',
    children: [
      { type: 'text', text: BOLD, marks: { bold: true } },
      { type: 'text', text: ' შეტყობინება ' },
      expect.objectContaining({ type: 'emoticon', code: ':yes:' }),
    ],
  },
];

// Compares to booleans, so that no failure message names the account.
live(
  'sends a message to its own account, reads it and deletes it',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const member = memberSession.store.get();
      const form = await fetchMessageForm(`${NEW_MESSAGE_LINK}&MID=${member?.id}`);
      const recipient = form.recipient.value;
      const isSelf =
        recipient === member?.name &&
        recipient.toLowerCase() === credentials.username.toLowerCase();
      expect(isSelf).toBe(true);
      const draft = { recipient, subject: SUBJECT, text: writeText() };
      expect(messageProblem(draft)).toBeNull();
      expect(await sendMessage({ form, draft })).toEqual({ kind: 'sent' });

      const [listed] = (await fetchMessageList('in')).messages;
      console.log(`New: ${memberSession.newMessages.get()}`);
      expect([listed.subject, listed.unread]).toEqual([SUBJECT, true]);
      expect(listed.member.id === member?.id).toBe(true);
      const message = await fetchMessage(listed.url);
      expect(message.body).toEqual(EXPECTED_BODY);
      expect(message.author.id === member?.id).toBe(true);
      const read = (await fetchMessageList('in')).messages.find(({ id }) => id === message.id);
      expect(read?.unread).toBe(false);
      const reply = await fetchMessageForm(message.replyUrl ?? '');
      expect(reply.recipient.value === member?.name).toBe(true);
      expect(reply.message.value).toMatch(/^\[QUOTE\]/);

      const deleted = await deleteMessage(message);
      console.log(deleted);
      const left = (await fetchMessageList('in')).messages.map(({ id }) => id);
      expect(left).not.toContain(message.id);
      expect(deleted).toEqual({ kind: 'deleted' });
    } finally {
      console.log(seen.join('\n'));
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
  },
  180_000,
);

live(
  'adds its own account to its contacts',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const id = memberSession.store.get()?.id ?? 0;
      const { contactUrl } = await fetchProfile(id);
      expect(contactUrl?.endsWith(`&MID=${id}`)).toBe(true);
      const { kind } = await addContact(contactUrl ?? '');
      console.log(`Contact: ${kind}`);
      // A second run finds the account in the list already.
      expect(['added', 'refused']).toContain(kind);
    } finally {
      console.log(seen.join('\n'));
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
  },
  180_000,
);
