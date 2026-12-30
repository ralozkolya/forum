import { Networking } from 'react-native';

import { fixture } from '../../../fixtures/load';

const BOARD = 'https://forum.ge/';

// The account that the pages in fixtures/member were saved with.
export const MEMBER = { id: 9000551, name: 'user551' };

export const guestHome = () => fixture('home/home.html');
export const memberHome = () => fixture('member/home.html');
export const wrongPasswordPage = () => fixture('member/wrong-password.html');
export const signedInPage = () => fixture('member/signed-in.html');
export const logoutPage = () => fixture('member/logout.html');
export const signedOutPage = () => fixture('member/signed-out.html');

function replaceOnce(page: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(page)) throw new Error(`${pattern} is not on the page`);
  return page.replace(pattern, () => replacement);
}

export const loginPage = (action?: string) => {
  const page = fixture('member/login.html');
  return action === undefined
    ? page
    : replaceOnce(page, /<form action="[^"]*"(?=[^>]*name='LOGIN')/, `<form action="${action}"`);
};

export const withUserBar = (bar: string) =>
  replaceOnce(memberHome(), /<strong>შემოსული ხართ როგორც:[\s\S]*?გასვლა<\/a>/, bar);

/** The member's home page as served at a moment, with the time their time zone gives it. */
export const homeShowingTime = (time: string) =>
  replaceOnce(memberHome(), /(?<=ახლა არის: )[^<]*/, `${time} `);

interface Answer {
  status?: number;
  headers?: Record<string, string>;
  html: string;
}

export interface AccountRequest {
  url: string;
  method: string;
  body: string | null;
  headers: Record<string, string>;
  redirect: string | undefined;
}

export const CHALLENGE_ANSWER: Answer = {
  status: 403,
  headers: { 'cf-mitigated': 'challenge' },
  html: '<title>Just a moment...</title>',
};

const REDIRECT_ERROR = "Redirect is not allowed when redirect mode is 'error'";

/** Stands in for forum.ge with one account, whose session lives in `site.signedIn`. */
export function installForumAccount(password: string, { signedIn = false } = {}) {
  const site = {
    signedIn,
    /** What the member is served as the home page. */
    home: memberHome(),
    form: loginPage(),
    login: null as Answer | 'redirect' | null,
    logoutWorks: true,
    cookiesClear: true,
    /** How many requests had been made when the cookies were cleared. */
    clearedAfter: null as number | null,
    challenge: null as ((request: AccountRequest) => boolean) | null,
    requests: [] as AccountRequest[],
  };
  const answer = (request: AccountRequest): Answer => {
    const { url, method, body } = request;
    if (site.challenge?.(request)) return CHALLENGE_ANSWER;
    if (/CODE=00/.test(url)) return { html: site.form };
    if (/CODE=01/.test(url) && method === 'POST') {
      const accepted = new URLSearchParams(body ?? '').get('PassWord') === password;
      if (site.login === 'redirect') {
        site.signedIn = accepted;
        throw new Error(REDIRECT_ERROR);
      }
      if (site.login) return site.login;
      site.signedIn = accepted;
      return { html: accepted ? signedInPage() : wrongPasswordPage() };
    }
    if (/CODE=03/.test(url)) {
      if (method !== 'POST' || body !== 'rl=Logout') return { html: logoutPage() };
      if (site.logoutWorks) site.signedIn = false;
      return { html: signedOutPage() };
    }
    if (url === BOARD) return { html: site.signedIn ? site.home : guestHome() };
    throw new Error(`Unexpected request: ${url}`);
  };
  const fake = async (
    url: string,
    init: { method?: string; body?: string; headers?: Record<string, string>; redirect?: string } = {},
  ) => {
    const request = {
      url,
      method: init.method ?? 'GET',
      body: init.body ?? null,
      headers: init.headers ?? {},
      redirect: init.redirect,
    };
    site.requests.push(request);
    const { status = 200, headers = {}, html } = answer(request);
    return {
      ok: status >= 200 && status < 300,
      status,
      url,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => html,
    };
  };
  globalThis.fetch = fake as unknown as typeof fetch;
  jest.spyOn(Networking, 'clearCookies').mockImplementation((callback) => {
    if (!site.cookiesClear) throw new Error('The cookies cannot be cleared');
    site.signedIn = false;
    site.clearedAfter = site.requests.length;
    callback(true);
  });
  return site;
}
