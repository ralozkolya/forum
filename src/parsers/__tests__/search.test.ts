import {
  floodPage,
  formPage,
  guestPage,
  nothingFoundPage,
  postsPage,
  RESULTS_URL,
  secondTopicsPage,
  tooShortPage,
  topicsPage,
  waitPage,
} from '@/lib/testing/searchSite';
import type { SearchPage } from '@/models/types';

import { parseRefreshTarget } from '../html';
import { parseSearchForm, parseSearchNotice, parseSearchPage } from '../search';

describe('the form', () => {
  const form = parseSearchForm(formPage());
  const values = (options: { value: string }[]) => options.map(({ value }) => value);

  test('has the forum tree without its drawing', () => {
    expect(form.allForums).toBe('all');
    expect(form.forums).toHaveLength(120);
    expect(form.forums.slice(0, 5)).toEqual([
      { value: 'c_16', name: 'საერთო ფორუმი', depth: 0 },
      { value: '19', name: 'General Discussion', depth: 1 },
      { value: '25', name: 'უსათაურო', depth: 1 },
      { value: '33', name: 'ფორუმის შესახებ', depth: 1 },
      { value: '70', name: 'სენატი', depth: 2 },
    ]);
    expect(form.forums.find(({ value }) => value === '81')?.name).toBe('TV & Satellite');
  });

  test('has every option and what is chosen at first', () => {
    expect(form.action).toBe('https://forum.ge/?act=Search&CODE=01');
    expect(form.hidden).toEqual([]);
    expect(form.hasSubforumsOption).toBe(true);
    expect(values(form.days)).toEqual(['1', '7', '30', '60', '90', '180', '365', '0']);
    expect(values(form.dayDirections)).toEqual(['older', 'newer']);
    expect(values(form.sortKeys)).toEqual(['last_post', 'posts', 'starter_name', 'forum_id']);
    expect(form.sortOrders).toEqual([
      { value: 'desc', label: 'descending order' },
      { value: 'asc', label: 'ascending order' },
    ]);
    expect(values(form.searchIn)).toEqual(['posts', 'titles']);
    expect(values(form.resultTypes)).toEqual(['topics', 'posts']);
    expect(form.defaults).toEqual({
      forums: [],
      includeSubforums: true,
      searchIn: 'posts',
      resultType: 'posts',
      days: '30',
      dayDirection: 'newer',
      sortKey: 'last_post',
      sortOrder: 'desc',
    });
  });

  test('is refused to guests', () => {
    expect(() => parseSearchForm(guestPage())).toThrow(
      expect.objectContaining({ kind: 'no_permission' }),
    );
  });

  test('is not taken for any other page', () => {
    expect(() => parseSearchForm(topicsPage())).toThrow(expect.objectContaining({ kind: 'parse' }));
  });
});

test('the answer to a search leads to its results', () => {
  expect(parseRefreshTarget(waitPage())).toBe(RESULTS_URL);
  expect(parseRefreshTarget(waitPage().replace(/&(?=CODE)/g, '&amp;'))).toBe(RESULTS_URL);
  expect(parseRefreshTarget(nothingFoundPage())).toBeNull();
});

test.each([
  ['nothing found', nothingFoundPage(), { kind: 'nothingFound' }],
  ['words that are too short', tooShortPage(), { kind: 'badWords', minLength: 3 }],
  ['flood control', floodPage(20), { kind: 'flood', seconds: 20 }],
  ['a guest', guestPage(), { kind: 'signInNeeded' }],
  ['results', topicsPage(), null],
])('tells %s', (_, html, notice) => {
  expect(parseSearchNotice(html)).toEqual(notice);
});

test('keeps the text of a message it does not know', () => {
  const html = nothingFoundPage().replace(/Sorry, but we did[^<]*/, 'მოიცადეთ 20 წამი');
  expect(parseSearchNotice(html)).toEqual({ kind: 'message', text: 'მოიცადეთ 20 წამი' });
});

const topicsOf = ({ results }: SearchPage) =>
  results.map((result) => (result.type === 'topic' ? result : null));
const postsOf = ({ results }: SearchPage) =>
  results.map((result) => (result.type === 'post' ? result.post : null));

describe('topic results', () => {
  const page = parseSearchPage(topicsPage(), 0);

  test('tell where each topic is, who started it and what came last', () => {
    expect(topicsOf(page)).toHaveLength(5);
    expect(topicsOf(page)[0]).toEqual({
      type: 'topic',
      forum: { id: 38, name: 'სპორტი' },
      topic: {
        id: 900001001,
        title: 'ველოსიპედი',
        description: null,
        pinned: false,
        locked: false,
        poll: false,
        movedToForumId: null,
        starter: { id: 9000553, name: 'user553' },
        startedAt: null,
        replyCount: 240,
        viewCount: 1200,
        lastPostAt: Date.UTC(2026, 11, 27, 20, 35),
        lastPoster: { id: 9000554, name: 'user554' },
        lastPageOffset: 210,
        unread: false,
        firstUnreadUrl: null,
      },
    });
  });

  test('tell descriptions, polls and closed topics', () => {
    const topics = topicsOf(page).map((result) => result?.topic);
    expect(topics.map((topic) => topic?.description)).toEqual([
      null,
      'კითხვა',
      'Size: L; 29Inch',
      null,
      '100 ლარი',
    ]);
    expect(topics.map((topic) => topic?.poll)).toEqual([false, false, false, true, false]);
    expect(topics.map((topic) => topic?.locked)).toEqual([false, false, false, false, true]);
  });

  test('tell unread topics as the lists of topics do', () => {
    const link = 'https://forum.ge/?showtopic=900001001&amp;view=getnewpost';
    const html = topicsPage()
      .replace('f_hot_no.gif', 'f_hot.gif')
      .replace(/(?=<a href='[^']*showtopic=900001001)/, `<a href='${link}'><img src='newpost.gif'></a> `);
    const topics = topicsOf(parseSearchPage(html, 0)).map((result) => result?.topic);
    expect(topics.map((topic) => topic?.unread)).toEqual([true, false, false, false, false]);
    expect(topics[0]).toMatchObject({
      title: 'ველოსიპედი',
      firstUnreadUrl: 'https://forum.ge/?showtopic=900001001&view=getnewpost',
    });
  });

  test('tell the pages and their address', () => {
    expect(page.pagination).toEqual({
      offset: 0,
      perPage: 25,
      totalItems: 60,
      currentPage: 1,
      totalPages: 3,
    });
    expect(page.pagesUrl).toMatch(/^https:\/\/forum\.ge\/\?act=Search&nav=&CODE=show&searchid=0+&/);
    expect(parseSearchPage(secondTopicsPage(), 25).pagination).toMatchObject({
      offset: 25,
      currentPage: 2,
    });
  });

  test('that fit on one page have no others', () => {
    const page = parseSearchPage(topicsPage().replace(/multi_page_jump\([^)]*\)/g, ''), 0);
    expect(page.pagesUrl).toBeNull();
    expect(page.pagination).toMatchObject({ totalItems: 5, totalPages: 1, currentPage: 1 });
  });
});

describe('post results', () => {
  const page = parseSearchPage(postsPage(), 0);

  test('tell the post, its topic, its author and the time', () => {
    expect(postsOf(page)).toHaveLength(4);
    expect(postsOf(page)[0]).toEqual({
      id: 990001001,
      topicId: 900001001,
      topicTitle: 'ველოსიპედი',
      forum: { id: 38, name: 'სპორტი' },
      author: { id: 9000553, name: 'user553' },
      date: Date.UTC(2026, 11, 27, 20, 35),
      excerpt: 'ვეძებ ველოსიპედის მაღაზიას. გთხოვთ მირჩიოთ & მომწეროთ ბმული',
    });
    expect(postsOf(page)[3]).toMatchObject({ author: { id: null, name: 'unlinked1' } });
    expect(page.pagination).toMatchObject({ totalItems: 30, totalPages: 2 });
  });

  test('leave out quotes, emoticons and images', () => {
    expect(postsOf(page).map((post) => post?.excerpt)).toEqual([
      expect.any(String),
      'ახალი პასუხი',
      null,
      'მოკლე პასუხი',
    ]);
  });

  test('cut a long text', () => {
    const long = postsPage().replace('მოკლე პასუხი', 'ა'.repeat(1000));
    expect(postsOf(parseSearchPage(long, 0))[3]?.excerpt).toBe(`${'ა'.repeat(300)}…`);
  });
});

test('a page without results is not taken for an empty list', () => {
  expect(() => parseSearchPage(formPage(), 0)).toThrow(expect.objectContaining({ kind: 'parse' }));
  expect(() => parseSearchPage(nothingFoundPage(), 0)).toThrow(
    expect.objectContaining({ kind: 'site_message' }),
  );
});
