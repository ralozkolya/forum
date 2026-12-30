import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';
import { errorPage } from './moderationSite';

export const FORM_URL = 'https://forum.ge/?act=Search';
export const SEND_URL = 'https://forum.ge/?act=Search&CODE=01';

export const MEMBER_POSTS_URL = 'https://forum.ge/?act=Search&CODE=getalluser&mid=7';

const SEARCH_ID = '0'.repeat(32);
const WORD = encodeURIComponent('ველოსიპედი');
export const RESULTS_URL = `https://forum.ge/?act=Search&CODE=show&searchid=${SEARCH_ID}&search_in=titles&result_type=topics&highlite=${WORD}`;
const pagesUrl = (kind: string) =>
  `https://forum.ge/?act=Search&nav=&CODE=show&searchid=${SEARCH_ID}&${kind}&hl=${WORD}`;
export const TOPIC_PAGES_URL = pagesUrl('search_in=titles&result_type=topics');

export const formPage = () => fixture('member/search-form.html');
export const waitPage = () => fixture('member/search-wait.html');
export const topicsPage = () => fixture('member/search-topics.html');
export const postsPage = () => fixture('member/search-posts.html');
export const nothingFoundPage = () => fixture('member/search-none.html');
export const tooShortPage = () => fixture('member/search-short.html');
export const guestPage = () =>
  errorPage('უკაცრავად, მაგრამ თქვენ არ გაქვთ ამ ფუნქციის გამოყენების უფლება.');
// Written after IPB 1.3's texts. The forum was never seen to answer this.
export const floodPage = (seconds = 20) =>
  errorPage(`Flood control is enabled, please wait ${seconds} seconds before searching again`);

/** The second page as its own links describe it: they have lost the words. */
export const secondTopicsPage = () =>
  topicsPage()
    .replace(/hl=ველოსიპედი(?=['&])/g, 'hl=')
    .replaceAll('<b>[1]</b>', '<b>[2]</b>')
    .replaceAll('9000010', '9000020');

type Answer = string | { status?: number; headers?: Record<string, string>; html: string } | Error;

export interface SearchRequest {
  url: string;
  method: string;
  body: string | null;
}

/** Stands in for forum.ge's search. Every answer can be replaced. */
export function installSearchSite() {
  const site = {
    form: formPage() as Answer,
    answer: waitPage() as Answer,
    results: ((url) => (url.includes('&st=') ? secondTopicsPage() : topicsPage())) as (
      url: string,
    ) => Answer,
    other: null as ((url: string) => Answer) | null,
    requests: [] as SearchRequest[],
    log: () => site.requests.map(({ method, url }) => `${method} ${url}`),
    sent: () => site.requests.filter(({ method }) => method === 'POST'),
  };
  const answerTo = ({ url, method }: SearchRequest): Answer => {
    if (method === 'POST' || url.includes('CODE=getalluser')) return site.answer;
    if (url === FORM_URL) return site.form;
    if (url.includes('CODE=show')) return site.results(url);
    if (site.other) return site.other(url);
    throw new Error(`Unexpected request: ${url}`);
  };
  const fake = async (url: string, init: { method?: string; body?: string } = {}) => {
    const request = { url, method: init.method ?? 'GET', body: init.body ?? null };
    site.requests.push(request);
    const answer = answerTo(request);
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

export { CHALLENGE_ANSWER };
