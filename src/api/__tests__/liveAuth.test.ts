import fs from 'node:fs';
import https from 'node:https';

import { Networking } from 'react-native';

import { signIn, signOut, type Credentials } from '../auth';
import { fetchForum, fetchHome, fetchProfile } from '../index';
import { memberSession } from '../memberSession';
import { searchMemberPosts } from '../search';

// The path of a JSON file with a username and a password, kept outside the repository.
const accountFile = process.env.LIVE_ACCOUNT;
const live = process.env.LIVE === '1' && accountFile ? test : test.skip;

const PAUSE_MS = 3500;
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

// Like Android's: keeps the cookies of every answer, and then refuses a redirect.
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
      seen.push(`${init.method ?? 'GET'} ${new URL(url).search.replace(/\b(s|showuser|mid|searchid)=\w+/g, '$1=…')} ${status}`);
      keepCookies(response.headers['set-cookie']);
      if (status >= 300 && status < 400) {
        response.resume();
        reject(new Error("Redirect is not allowed when redirect mode is 'error'"));
        return;
      }
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () =>
        resolve({
          ok: status >= 200 && status < 300,
          status,
          url,
          headers: new Map(Object.entries(response.headers)),
          text: async () => Buffer.concat(chunks).toString('utf8'),
        }),
      );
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

// Compares to booleans, so that no failure message names the account.
live(
  'signs in, reads pages as the member, and signs out',
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    let id = 0;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const member = memberSession.store.get();
      id = member?.id ?? 0;
      expect(id > 0).toBe(true);
      expect(member?.name.toLowerCase() === credentials.username.toLowerCase()).toBe(true);
      expect(member?.utcOffset).toEqual(expect.any(Number));

      expect((await fetchForum(29)).topics.length).toBeGreaterThan(4);
      const profile = await fetchProfile(id);
      expect(profile.name === member?.name).toBe(true);
      expect(profile.activity.online).toBe(true);
      expect(memberSession.store.get()?.id === id).toBe(true);
    } finally {
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
    expect(memberSession.store.get()).toBeNull();
    await fetchHome();
    expect(memberSession.store.get()).toBeNull();
    console.log(seen.join('\n'));
  },
  120_000,
);

live(
  "starts the search for the member's last posts",
  async () => {
    const credentials = JSON.parse(fs.readFileSync(accountFile ?? '', 'utf8')) as Credentials;
    try {
      expect((await signIn(credentials)).kind).toBe('signedIn');
      const { postsSearchUrl } = await fetchProfile(memberSession.store.get()?.id ?? 0);
      const answer = await searchMemberPosts(postsSearchUrl ?? '');
      expect(['results', 'nothingFound']).toContain(answer.kind);
    } finally {
      expect((await signOut(SIGN_OUT_LIMIT_MS)).kind).toBe('signedOut');
    }
    console.log(seen.join('\n'));
  },
  120_000,
);
