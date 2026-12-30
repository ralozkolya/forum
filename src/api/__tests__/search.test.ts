import { QueryClient, QueryObserver } from '@tanstack/react-query';

import { searchFormOptions, searchPageOptions } from '@/hooks/useSearch';
import { signOutAndReload } from '@/lib/auth';
import { queryClient, retryFailedQueries } from '@/lib/queryClient';
import { installForumAccount, MEMBER } from '@/lib/testing/forumAccount';
import {
  CHALLENGE_ANSWER,
  floodPage,
  FORM_URL,
  formPage,
  guestPage,
  installSearchSite,
  MEMBER_POSTS_URL,
  nothingFoundPage,
  RESULTS_URL,
  SEND_URL,
  tooShortPage,
  TOPIC_PAGES_URL,
  waitPage,
} from '@/lib/testing/searchSite';
import { ForumError, type SearchForm, type SearchQuery } from '@/models/types';
import { parseSearchForm } from '@/parsers/search';

import { fetchPostOffset } from '../index';
import { memberSession } from '../memberSession';
import {
  fetchSearchForm,
  fetchSearchPage,
  searchMemberPosts,
  searchProblem,
  sendSearch,
} from '../search';
import { browserSession } from '../session';

const realFetch = globalThis.fetch;
const form = parseSearchForm(formPage());
let site: ReturnType<typeof installSearchSite>;

const query = (changes: Partial<SearchQuery> = {}): SearchQuery => ({
  ...form.defaults,
  words: 'ველოსიპედი',
  memberName: '',
  ...changes,
});
const search = (changes?: Partial<SearchQuery>, changedForm: Partial<SearchForm> = {}) =>
  sendSearch({ ...form, ...changedForm }, query(changes));
const fieldsSent = () => [...new URLSearchParams(site.sent()[0].body ?? '')];

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installSearchSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the request', () => {
  test('is what the form sends when nothing is changed', async () => {
    await expect(search()).resolves.toEqual({ kind: 'results', url: RESULTS_URL });
    expect(site.log()).toEqual([`POST ${SEND_URL}`]);
    expect(fieldsSent()).toEqual([
      ['keywords', 'ველოსიპედი'],
      ['namesearch', ''],
      ['forums[]', 'all'],
      ['searchsubs', '1'],
      ['prune', '30'],
      ['prune_type', 'newer'],
      ['sort_key', 'last_post'],
      ['sort_order', 'desc'],
      ['search_in', 'posts'],
      ['result_type', 'posts'],
    ]);
  });

  test('has Georgian words as UTF-8', async () => {
    await search({ words: ' მთის ველო & co ' });
    expect(site.sent()[0].body).toMatch(
      /^keywords=%E1%83%9B%E1%83%97%E1%83%98%E1%83%A1\+%E1%83%95%E1%83%94%E1%83%9A%E1%83%9D\+%26\+co&/,
    );
  });

  test('has every chosen forum and option, and the hidden fields', async () => {
    await search(
      { forums: ['c_16', '38'], includeSubforums: false, days: '0', memberName: 'user1' },
      { hidden: [['key', 'a b']] },
    );
    const sent = fieldsSent();
    expect(sent[0]).toEqual(['key', 'a b']);
    expect(sent.filter(([name]) => name === 'forums[]')).toEqual([
      ['forums[]', 'c_16'],
      ['forums[]', '38'],
    ]);
    expect(sent).toContainEqual(['namesearch', 'user1']);
    expect(sent).toContainEqual(['prune', '0']);
    expect(sent.map(([name]) => name)).not.toContain('searchsubs');
  });

  test.each(['https://example.com/?act=Search&CODE=01', 'http://forum.ge/?act=Search', '//x.ge/?a'])(
    'is not sent to %s',
    async (action) => {
      await expect(search({}, { action })).resolves.toEqual({ kind: 'failed' });
      expect(site.requests).toEqual([]);
    },
  );

  test('is not sent when the forum is known to refuse it', async () => {
    expect(searchProblem({ words: ' ', memberName: '' })).toBe('empty');
    expect(searchProblem({ words: 'ab', memberName: '' })).toBe('tooShort');
    expect(searchProblem({ words: 'ab', memberName: 'user1' })).toBe('tooShort');
    expect(searchProblem({ words: '', memberName: 'user1' })).toBeNull();
    expect(searchProblem({ words: 'abc', memberName: '' })).toBeNull();
    // Whether the forum counts letters or bytes is unknown, so it decides.
    expect(searchProblem({ words: 'მე', memberName: '' })).toBeNull();
    await expect(search({ words: 'ab' })).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });
});

const ANSWERS: [string, typeof site.answer, object][] = [
  ['nothing found', nothingFoundPage(), { kind: 'nothingFound' }],
  ['flood control', floodPage(15), { kind: 'flood', seconds: 15 }],
  ['refused words', tooShortPage(), { kind: 'badWords', minLength: 3 }],
  ['a session that ended', guestPage(), { kind: 'signInNeeded' }],
  ['an unknown page', '<html></html>', { kind: 'failed' }],
  ['a server error', { status: 500, html: '' }, { kind: 'failed' }],
  ['no network', new Error('offline'), { kind: 'failed' }],
];

describe('the answer', () => {
  test.each([
    ...ANSWERS,
    ['a browser check', CHALLENGE_ANSWER, { kind: 'blocked', url: SEND_URL }],
  ])('of %s is asked for once', async (_, answer, outcome) => {
    site.answer = answer;
    await expect(search()).resolves.toMatchObject(outcome);
    expect(site.log()).toEqual([`POST ${SEND_URL}`]);
  });

  test.each([
    'https://example.com/?act=Search&CODE=show&searchid=0123',
    'https://forum.ge/?act=Login&CODE=03',
    'https://forum.ge/?act=Search&CODE=getnew',
    'https://forum.ge/?act=Search&CODE=show',
  ])('does not lead to %s', async (target) => {
    site.answer = waitPage().replaceAll(RESULTS_URL, target);
    await expect(search()).resolves.toEqual({ kind: 'failed' });
  });
});

describe('the results', () => {
  test('are requested once, at the address the forum gave', async () => {
    const answer = await search();
    const url = answer.kind === 'results' ? answer.url : '';
    const page = await fetchSearchPage(url);
    expect(page).toMatchObject({ kind: 'page', page: { pagination: { totalPages: 3 } } });
    expect(site.log()).toEqual([`POST ${SEND_URL}`, `GET ${RESULTS_URL}`]);
  });

  test('have further pages at the address their own links have', async () => {
    await search();
    const first = await fetchSearchPage(RESULTS_URL);
    const pagesUrl = first.kind === 'page' ? first.page.pagesUrl : null;
    await fetchSearchPage(pagesUrl ?? '', 25);
    expect(site.log().at(-1)).toBe(`GET ${TOPIC_PAGES_URL}&st=25`);
  });

  // OkHttp encodes these, and an address that differs from the requested one is refused.
  test('can be of words with characters that addresses may not have', async () => {
    await search();
    await fetchSearchPage(`${TOPIC_PAGES_URL.replace(/hl=.*/, '')}hl=c# 100% "it's"`, 25);
    expect(site.requests.at(-1)?.url).toMatch(/&hl=c%23%20100%25%20%22it%27s%22&st=25$/);
  });

  test('are only requested for a search made in the app', async () => {
    const other = RESULTS_URL.replace(/searchid=0+/, `searchid=${'f'.repeat(32)}`);
    await search();
    site.requests.length = 0;
    for (const url of [other, FORM_URL, 'https://example.com/?act=Search&CODE=show', '']) {
      await expect(fetchSearchPage(url)).rejects.toMatchObject({ kind: 'not_found' });
    }
    expect(site.requests).toEqual([]);
  });

  test.each([
    ['flood control', floodPage(15), { kind: 'flood', seconds: 15 }],
    ['nothing', nothingFoundPage(), { kind: 'nothingFound' }],
  ])('can be %s', async (_, page, outcome) => {
    await search();
    site.results = () => page;
    await expect(fetchSearchPage(RESULTS_URL)).resolves.toEqual(outcome);
  });
});

test('the form is refused to guests', async () => {
  site.form = guestPage();
  await expect(fetchSearchForm()).rejects.toMatchObject({ kind: 'no_permission' });
});

describe("a member's last posts", () => {
  test('are searched for once, and their pages may then be requested', async () => {
    await expect(searchMemberPosts(MEMBER_POSTS_URL)).resolves.toEqual({
      kind: 'results',
      url: RESULTS_URL,
    });
    await expect(fetchSearchPage(RESULTS_URL)).resolves.toMatchObject({ kind: 'page' });
    expect(site.log()).toEqual([`GET ${MEMBER_POSTS_URL}`, `GET ${RESULTS_URL}`]);
  });

  test('can have results at an address with one more parameter', async () => {
    const url = `https://forum.ge/?act=Search&nav=au&CODE=show&searchid=${'a1'.repeat(16)}&search_in=posts&result_type=posts`;
    site.answer = waitPage().replaceAll(RESULTS_URL, url);
    await expect(searchMemberPosts(MEMBER_POSTS_URL)).resolves.toEqual({ kind: 'results', url });
    await expect(fetchSearchPage(url)).resolves.toMatchObject({ kind: 'page' });
  });

  test('are searched for by the link a guest gets, which has a session id', async () => {
    const link = MEMBER_POSTS_URL.replace('?', '?s=0&');
    await expect(searchMemberPosts(link)).resolves.toMatchObject({ kind: 'results' });
    expect(site.log()).toEqual([`GET ${link}`]);
  });

  test.each([
    'https://forum.ge/?act=Search&CODE=getnew&mid=7',
    'https://forum.ge/?act=Search&CODE=getalluser',
    'https://forum.ge/?act=Search&CODE=getalluser&mid=',
    'https://forum.ge/?act=Search&CODE=getalluser&mid=7a',
    'https://forum.ge/?act=Msg&CODE=getalluser&mid=7',
    `${MEMBER_POSTS_URL}&st=25`,
    MEMBER_POSTS_URL.replace('https:', 'http:'),
    MEMBER_POSTS_URL.replace('forum.ge', 'example.com'),
    MEMBER_POSTS_URL.replace('forum.ge', 'forum.ge.example.com'),
  ])('are not searched for at %s', async (link) => {
    await expect(searchMemberPosts(link)).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test.each([
    ...ANSWERS,
    ['a browser check', CHALLENGE_ANSWER, { kind: 'blocked', url: MEMBER_POSTS_URL }],
  ])('are asked for once when the answer is %s', async (_, answer, outcome) => {
    site.answer = answer;
    await expect(searchMemberPosts(MEMBER_POSTS_URL)).resolves.toMatchObject(outcome);
    expect(site.log()).toEqual([`GET ${MEMBER_POSTS_URL}`]);
  });
});

describe('nothing is requested by itself', () => {
  const position = { address: RESULTS_URL, offset: 0 };
  test.each([
    ['the form', searchFormOptions(1)],
    ['the results', searchPageOptions(RESULTS_URL, position)],
  ])('%s', (_, options) => {
    expect(options).toMatchObject({
      staleTime: Infinity,
      gcTime: Infinity,
      retry: false,
      refetchOnMount: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchInterval: false,
      networkMode: 'always',
    });
  });

  test('a failed page is not tried again, even by the defaults of the app', async () => {
    await search();
    site.requests.length = 0;
    site.results = () => new Error('offline');
    await expect(
      queryClient.fetchQuery(searchPageOptions(RESULTS_URL, position)),
    ).rejects.toMatchObject({ kind: 'network' });
    expect(site.requests).toHaveLength(1);
    queryClient.clear();
  });

  test('signing out reloads the open screens, but repeats no search', async () => {
    installForumAccount('secret', { signedIn: true });
    const client = new QueryClient();
    const open = (key: string) => {
      const queryFn = jest.fn().mockResolvedValue(key);
      new QueryObserver(client, { queryKey: [key, 1], queryFn }).subscribe(() => {});
      return queryFn;
    };
    const [forum, results] = [open('forum'), open('search')];
    await signOutAndReload(client);
    expect(memberSession.store.get()).toBeNull();
    expect(forum).toHaveBeenCalledTimes(2);
    expect(results).toHaveBeenCalledTimes(1);
    client.clear();
  });

  test('a browser check only repeats the search it interrupted', async () => {
    const client = new QueryClient();
    const cache = client.getQueryCache();
    const failing = async (key: string, kind: 'blocked' | 'network') => {
      const queryFn = jest.fn().mockRejectedValue(new ForumError(kind, ''));
      const options = { queryKey: ['search', 'results', key], queryFn, retry: false };
      await client.fetchQuery(options).catch(() => {});
      return queryFn;
    };
    const blocked = await failing('a', 'blocked');
    const offline = await failing('b', 'network');
    for (const entry of cache.getAll()) jest.spyOn(entry, 'isActive').mockReturnValue(true);
    await retryFailedQueries(client);
    expect(blocked).toHaveBeenCalledTimes(2);
    expect(offline).toHaveBeenCalledTimes(1);
    client.clear();
  });
});

describe('the place of a post', () => {
  const FIND_POST = 'https://forum.ge/?showtopic=7&view=findpost&p=70';
  const redirect = (location: string) => ({ status: 302, headers: { location }, html: '' });

  test('is read from where the forum redirects to, without going there', async () => {
    site.other = () => redirect('https://forum.ge/?s=0&showtopic=7&f=&st=210&#entry70');
    await expect(fetchPostOffset(7, 70)).resolves.toBe(210);
    expect(site.log()).toEqual([`GET ${FIND_POST}`]);
  });

  test.each([
    ['another topic', redirect('https://forum.ge/?showtopic=8&st=210')],
    ['no redirect', { html: '<html></html>' }],
  ])('is the first page after %s', async (_, answer) => {
    site.other = () => answer;
    await expect(fetchPostOffset(7, 70)).resolves.toBe(0);
  });
});
