import {
  CHALLENGE_ANSWER,
  guestHome,
  installForumAccount,
  loginPage,
  MEMBER,
  memberHome,
  withUserBar,
} from '@/lib/testing/forumAccount';
import { parseSessionMarker } from '@/parsers/member';

import { fixture } from '../../../fixtures/load';
import { forumAddress, LOGIN_URL, loginBody, signIn, signOut } from '../auth';
import { fetchForum } from '../index';
import { memberSession } from '../memberSession';
import { browserSession } from '../session';

const PASSWORD = 'p&ss wörd+1=პ';
const CREDENTIALS = { username: 'ნინო b', password: PASSWORD };
const HOME = 'https://forum.ge/';
const ACTION = `${HOME}?s=00000000000000000000000000000000&act=Login&CODE=01`;
const LOGOUT = `${HOME}?act=Login&CODE=03`;
const realFetch = globalThis.fetch;

let site: ReturnType<typeof installForumAccount>;
const urls = () => site.requests.map(({ url }) => url);

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(null));
  site = installForumAccount(PASSWORD);
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the request', () => {
  test('is the form of the live page, encoded as UTF-8, with a persistent login', async () => {
    await signIn(CREDENTIALS);
    expect(urls()).toEqual([LOGIN_URL, ACTION, HOME]);
    const [, post] = site.requests;
    expect(post).toMatchObject({
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(post.body).toBe(
      'referer=&UserName=%E1%83%9C%E1%83%98%E1%83%9C%E1%83%9D+b&PassWord=p%26ss+w%C3%B6rd%2B1%3D%E1%83%9E&CookieDate=1',
    );
    for (const { url, body } of site.requests.filter((request) => request !== post)) {
      expect(body).toBeNull();
      expect(url).not.toMatch(/PassWord|UserName/i);
    }
  });

  test('hidden fields cannot replace the credentials', () => {
    const form = { action: ACTION, hidden: [['PassWord', 'x'], ['key', '1']] as [string, string][] };
    expect(loginBody(form, { username: 'a', password: 'b' })).toBe(
      'key=1&UserName=a&PassWord=b&CookieDate=1',
    );
  });

  test.each([
    'https://example.com/?act=Login',
    'http://forum.ge/?act=Login&CODE=01',
    'https://forum.ge.example.com/?act=Login',
    'https://forum.ge@example.com/?act=Login',
    'https://www.forum.ge/?act=Login',
    'https://forum.ge:8443/?act=Login',
    '//example.com/?act=Login',
    '/\\example.com/?act=Login',
    'https:\\\\example.com/?act=Login',
    'javascript:alert(1)',
  ])('is never sent to %s', async (action) => {
    expect(forumAddress(action)).toBeNull();
    site.form = loginPage(action);
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'failed' });
    expect(urls()).toEqual([LOGIN_URL]);
  });

  test.each(['?act=Login&CODE=01', '/?act=Login&CODE=01', 'https://forum.ge/?act=Login&CODE=01'])(
    '%s is an address of the forum',
    (action) => expect(forumAddress(action)).toBe('https://forum.ge/?act=Login&CODE=01'),
  );
});

describe('the answer', () => {
  test('a sign-in counts once a page shows the member', async () => {
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'signedIn' });
    expect(memberSession.store.get()).toEqual(MEMBER);
  });

  test('a redirect is not followed, and is confirmed the same way', async () => {
    site.login = 'redirect';
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'signedIn' });
    expect(urls()).toEqual([LOGIN_URL, ACTION, HOME]);
  });

  test('an answer that shows the member needs no other page', async () => {
    site.login = { html: memberHome() };
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'signedIn' });
    expect(urls()).toEqual([LOGIN_URL, ACTION]);
  });

  test('without a readable name in the page, the typed one is used', async () => {
    site.login = { html: withUserBar("<a href='?act=Login&amp;CODE=03'>x</a>") };
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'signedIn' });
    expect(memberSession.store.get()).toEqual({ id: null, name: CREDENTIALS.username });
  });

  test('the login form again, with its message, means wrong credentials', async () => {
    await expect(signIn({ ...CREDENTIALS, password: 'no' })).resolves.toEqual({
      kind: 'wrongCredentials',
    });
    expect(memberSession.store.get()).toBeNull();
  });

  const errorPage = (message: string) =>
    fixture('forum/f999999.html').replace(/Sorry, the link[^<]*/, message);

  test.each([
    ['Sorry, the password was wrong.', 'wrongCredentials'],
    ['You are banned.', 'failed'],
  ])('the error page "%s" means %s', async (message, kind) => {
    site.login = { html: errorPage(message) };
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind });
  });

  test('thanks without a session, a server error and a changed form are failures', async () => {
    site.login = { html: '<html></html>' };
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'failed' });
    site.login = { status: 500, html: '' };
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'failed' });
    site.form = guestHome();
    await expect(signIn(CREDENTIALS)).resolves.toEqual({ kind: 'failed' });
  });

  test('a browser check before the form keeps the credentials unsent', async () => {
    site.challenge = () => true;
    await expect(signIn(CREDENTIALS)).resolves.toEqual({
      kind: 'blocked',
      url: LOGIN_URL,
      afterVerification: false,
    });
    expect(site.requests).toHaveLength(1);
  });

  test('a browser check on the form itself leads to a page that can be opened', async () => {
    site.login = CHALLENGE_ANSWER;
    await browserSession.set('UA');
    await expect(signIn(CREDENTIALS)).resolves.toEqual({
      kind: 'blocked',
      url: LOGIN_URL,
      afterVerification: true,
    });
  });
});

describe('signing out', () => {
  beforeEach(async () => {
    site.signedIn = true;
    await memberSession.transition(() => memberSession.set(MEMBER));
  });

  test("uses the page's own link and form, and is confirmed by a guest page", async () => {
    const ended = jest.fn();
    const stop = memberSession.onEnded(ended);
    await expect(signOut()).resolves.toEqual({ kind: 'signedOut' });
    stop();
    expect(site.requests.map(({ method, url, body }) => [method, url, body])).toEqual([
      ['GET', HOME, null],
      ['GET', LOGOUT, null],
      ['POST', LOGOUT, 'rl=Logout'],
      ['GET', HOME, null],
    ]);
    expect(memberSession.store.get()).toBeNull();
    expect(ended).not.toHaveBeenCalled();
  });

  const isSignedOut = async () => {
    await expect(signOut()).resolves.toEqual({ kind: 'signedOut' });
    expect(memberSession.store.get()).toBeNull();
  };

  test('the cookies are cleared after the last request that needs them', async () => {
    await browserSession.set('UA');
    await isSignedOut();
    expect(site.requests).toHaveLength(4);
    expect(site.clearedAfter).toBe(4);
    expect(browserSession.userAgent()).toBeNull();
  });

  test('a session that goes on is left by clearing the cookies', async () => {
    site.logoutWorks = false;
    await isSignedOut();
    expect(site.clearedAfter).toBe(4);
  });

  test('an already ended session needs no request to end it', async () => {
    site.signedIn = false;
    await isSignedOut();
    expect(urls()).toEqual([HOME]);
    expect(site.clearedAfter).toBe(1);
  });

  test('an error page in place of the home page does not matter', async () => {
    site.home = fixture('forum/f999999.html');
    expect(parseSessionMarker(site.home)).toBeNull();
    await isSignedOut();
    expect(urls()).toEqual([HOME]);
    expect(site.clearedAfter).toBe(1);
  });

  test('a browser check does not matter, and its clearance is forgotten', async () => {
    await browserSession.set('UA');
    site.challenge = () => true;
    await isSignedOut();
    expect(site.clearedAfter).toBe(1);
    expect(browserSession.userAgent()).toBeNull();
    expect(browserSession.isRecentlyVerified()).toBe(false);
  });

  test('a network failure does not matter', async () => {
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    await isSignedOut();
    expect(site.clearedAfter).not.toBeNull();
  });

  test('a forum that never answers is given up on', async () => {
    globalThis.fetch = ((_url: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      })) as typeof fetch;
    jest.useFakeTimers();
    try {
      const result = signOut();
      await jest.advanceTimersByTimeAsync(7_999);
      expect(site.clearedAfter).toBeNull();
      expect(memberSession.store.get()).toEqual(MEMBER);
      await jest.advanceTimersByTimeAsync(1);
      expect(site.clearedAfter).not.toBeNull();
      await expect(result).resolves.toEqual({ kind: 'signedOut' });
      expect(memberSession.store.get()).toBeNull();
      expect(jest.getTimerCount()).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  describe('when the cookies cannot be cleared', () => {
    beforeEach(async () => {
      site.cookiesClear = false;
      await browserSession.set('UA');
    });

    test('the word of the forum is enough', async () => {
      await isSignedOut();
      expect(browserSession.userAgent()).toBe('UA');
    });

    test('a session that goes on is reported', async () => {
      site.logoutWorks = false;
      await expect(signOut()).resolves.toEqual({ kind: 'failed' });
      expect(memberSession.store.get()).toEqual(MEMBER);
      expect(browserSession.userAgent()).toBe('UA');
    });
  });
});

test("a member's own page size does not send a list back to its first page", async () => {
  const requested: string[] = [];
  globalThis.fetch = (async (url: string) => {
    requested.push(url);
    throw new Error('offline');
  }) as unknown as typeof fetch;
  await expect(fetchForum(29, { offset: 20 })).rejects.toThrow();
  await memberSession.set(MEMBER);
  await expect(fetchForum(29, { offset: 20 })).rejects.toThrow();
  expect(requested.map((url) => /st=\d+/.exec(url)?.[0])).toEqual(['st=0', 'st=20']);
});
