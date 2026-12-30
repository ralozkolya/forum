import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';
import { errorPage, TOPIC_ID } from './moderationSite';

export const SUBSCRIPTIONS_URL = 'https://forum.ge/?act=UserCP&CODE=26';
export const UNSUBSCRIBE_URL = 'https://forum.ge/?';
export const SECTIONS_URL = 'https://forum.ge/?act=UserCP&CODE=50';
export const untrackSectionLink = (id: number) => `https://forum.ge/?act=UserCP&CODE=51&f=${id}`;
/** Not on the list in the fixture. */
export const SECTION_ID = 28;
export const TRACK_SECTION_LINK = `https://forum.ge/?act=Track&f=${SECTION_ID}&type=forum`;
export const TRACK_LINK = `https://forum.ge/?act=Track&f=28&t=${TOPIC_ID}`;

// The topics in the fixture. Only the first has new posts.
export const UNREAD_TOPIC = { id: 900000901, subscriptionId: 960000001, title: 'Keyboards & launchers' };
export const READ_TOPIC = { id: 900000902, subscriptionId: 960000002, title: 'მოკლე სათაური' };
export const OLD_TOPIC = { id: 900000903, subscriptionId: 960000003, title: 'Old browsers' };

// The sections in the fixture. Only the first has new posts.
export const UNREAD_SECTION = { id: 25, name: 'უსათაურო' };
export const READ_SECTION = { id: 19, name: 'General Discussion' };
export const OTHER_SECTION = { id: 103, name: 'Android Club' };

export const sectionsPage = () => fixture('member/section-subscriptions.html');
export const noSectionsPage = () => fixture('member/section-subscriptions-empty.html');
export const subscriptionsPage = () => fixture('member/subscriptions.html');
export const noSubscriptionsPage = () => fixture('member/subscriptions-empty.html');
export const subscribedPage = () => fixture('member/subscribed.html');
export const alreadySubscribedPage = () => fixture('member/already-subscribed.html');
export const REFUSAL = 'Subscriptions are closed';
export const subscriptionRefusedPage = () => errorPage(REFUSAL);

type Answer = string | { status?: number; headers?: Record<string, string>; html: string } | Error;

export interface SubscriptionsRequest {
  url: string;
  method: string;
  body: string | null;
  redirect: string | undefined;
}

type Fetch = typeof globalThis.fetch;

/** Stands in for the forum's subscriptions. Every answer can be replaced. */
export function installSubscriptionsSite(otherPages?: Fetch) {
  const site = {
    list: subscriptionsPage() as Answer,
    sections: sectionsPage() as Answer,
    track: subscribedPage() as Answer,
    unsubscribe: { status: 302, headers: { location: SUBSCRIPTIONS_URL }, html: '' } as Answer,
    unsubscribeSection: { status: 302, headers: { location: SECTIONS_URL }, html: '' } as Answer,
    challenge: null as ((request: SubscriptionsRequest) => boolean) | null,
    // Everything is answered only once this resolves.
    gate: Promise.resolve(),
    requests: [] as SubscriptionsRequest[],
    log: () => site.requests.map(({ method, url }) => `${method} ${url}`),
    /** How often the list was loaded, each time from both pages. */
    lists: () => site.requests.filter(({ url }) => url === SUBSCRIPTIONS_URL).length,
  };
  const answerTo = ({ url, method }: SubscriptionsRequest): Answer => {
    if (method === 'POST' && url === SUBSCRIPTIONS_URL) return site.list;
    if (method === 'POST' && url === UNSUBSCRIBE_URL) return site.unsubscribe;
    if (method === 'GET' && url === SECTIONS_URL) return site.sections;
    if (method === 'GET' && (url === TRACK_LINK || url === TRACK_SECTION_LINK)) return site.track;
    if (method === 'GET' && /CODE=51&f=\d+$/.test(url)) return site.unsubscribeSection;
    throw new Error(`Unexpected request: ${method} ${url}`);
  };
  const fake = async (
    url: string,
    init: { method?: string; body?: string; redirect?: string } = {},
  ) => {
    const { method = 'GET', body = null, redirect } = init;
    if (otherPages && url !== SUBSCRIPTIONS_URL && url !== SECTIONS_URL) return otherPages(url, init as RequestInit);
    const request = { url, method, body, redirect };
    site.requests.push(request);
    await site.gate;
    const answer = site.challenge?.(request) ? CHALLENGE_ANSWER : answerTo(request);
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
  globalThis.fetch = fake as unknown as Fetch;
  return site;
}
