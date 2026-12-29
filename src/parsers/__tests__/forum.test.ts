import { parseForum } from '../forum';
import { fixture, idsIn } from '../../../fixtures/load';

const page = (name: string, offset = 0) => parseForum(fixture(`forum/${name}.html`), offset);

test.each([
  ['f24-p1', 0, 40],
  ['f28-p1', 0, 40],
  ['f28-sort-title', 40, 40],
  ['f29-p1', 0, 40],
  ['f29-p2', 40, 40],
  ['f29-last', 600, 20],
  ['f29-beyond', 99960, 0],
  ['f48', 0, 40],
  ['f85', 0, 40],
  ['f85-prune30', 0, 1],
  ['f85-empty', 0, 0],
  ['f98', 0, 40],
])('%s lists exactly the topics the page announces', (name, offset, count) => {
  const html = fixture(`forum/${name}.html`);
  const { topics } = parseForum(html, offset);
  expect(topics.map((t) => t.id)).toEqual(idsIn(html, /<!-- Begin (?:Pinned )?Topic Entry (\d+) -->/g));
  expect(topics).toHaveLength(count);
  expect(topics.filter((t) => t.pinned).map((t) => t.id)).toEqual(
    idsIn(html, /<!-- Begin Pinned Topic Entry (\d+) -->/g),
  );
  for (const topic of topics) {
    expect(topic.title).not.toBe('');
    expect(topic.startedAt).not.toBeNull();
    expect(topic.lastPostAt).not.toBeNull();
    expect(topic.lastPoster?.id).toEqual(expect.any(Number));
    expect(topic.replyCount === null).toBe(topic.movedToForumId !== null);
  }
});

test('the last page is the last one the site links to', () => {
  const html = fixture('forum/f28-p1.html');
  for (const topic of parseForum(html, 0).topics) {
    const row = html.slice(html.indexOf(`Topic Entry ${topic.id} -->`)).split('<!-- End')[0];
    const starts = idsIn(row, /&amp;st=(\d+)'/g);
    expect(topic.lastPageOffset).toBe(Math.max(0, ...starts));
  }
});

test("page links follow the member's own page size", () => {
  const html = fixture('forum/f28-p1.html').replace(/&amp;st=(\d+)'>(\D*)\d+ /g, (_, start, dots) => {
    const offset = Math.floor(Number(start) / 30) * 30;
    return `&amp;st=${offset}'>${dots}${offset / 30 + 1} `;
  });
  expect(parseForum(html, 0).topics[0]).toMatchObject({ lastPageOffset: 840 });
});

test('the list a member sees has the same rows', () => {
  const html = fixture('member/forum.html');
  const { forum, pagination, subforums, topics } = parseForum(html, 0);
  expect(forum).toEqual({ id: 28, name: 'Games' });
  expect(pagination).toMatchObject({ perPage: 40, currentPage: 1, totalPages: 192 });
  expect(subforums).toHaveLength(6);
  expect(topics.map((t) => t.id)).toEqual(
    idsIn(html, /<!-- Begin (?:Pinned )?Topic Entry (\d+) -->/g),
  );
  for (const topic of topics) {
    expect([topic.startedAt, topic.lastPostAt, topic.starter, topic.lastPoster]).not.toContain(null);
  }
});

test('reads one pinned topic completely', () => {
  expect(page('f28-p1').topics[0]).toEqual({
    id: 900000047,
    title: 'შჩადრ-ნტიდსნყ სღყნშც, თჭეჟხიდვ, ალზლდადოკ, ღპჟწხხპ',
    description: 'მძპღ 2',
    pinned: true,
    locked: false,
    poll: false,
    movedToForumId: null,
    starter: { id: 9000064, name: 'user64' },
    startedAt: Date.parse('2016-05-05T08:49:00Z'),
    replyCount: 860,
    viewCount: 255898,
    lastPostAt: Date.parse('2026-06-05T09:54:00Z'),
    lastPoster: { id: 9000063, name: 'user63' },
    lastPageOffset: 855,
    unread: false,
    firstUnreadUrl: null,
  });
});

test('counts flags', () => {
  const count = (name: string) => {
    const { topics } = page(name);
    return [topics.filter((t) => t.pinned), topics.filter((t) => t.locked), topics.filter((t) => t.poll)].map(
      (list) => list.length,
    );
  };
  expect(count('f29-p1')).toEqual([7, 4, 1]);
  expect(count('f28-p1')).toEqual([6, 3, 1]);
  expect(count('f24-p1')).toEqual([7, 3, 0]);
});

test('pagination', () => {
  expect(page('f28-p1').pagination).toEqual({
    offset: 0,
    perPage: 40,
    totalItems: 7645,
    currentPage: 1,
    totalPages: 192,
  });
  expect(page('f29-p1').pagination).toMatchObject({ totalItems: 620, totalPages: 16, currentPage: 1 });
  expect(page('f29-p2', 40).pagination).toMatchObject({ offset: 40, currentPage: 2 });
  expect(page('f29-last', 600).pagination).toMatchObject({ currentPage: 16, totalPages: 16 });
  expect(page('f29-beyond', 99960).pagination).toMatchObject({ totalItems: 620, totalPages: 16 });
  expect(page('f85-prune30').pagination).toMatchObject({ totalItems: 1, currentPage: 1, totalPages: 1 });
  expect(page('f85-empty').pagination).toMatchObject({ totalItems: 0, currentPage: 1, totalPages: 1 });
});

test('keeps the name of a starter without a profile link', () => {
  const topic = page('f28-sort-title', 40).topics.find((t) => t.id === 900000093);
  expect(topic).toMatchObject({ title: '!!Tgblu nto Numiql!!', starter: { id: null, name: 'unlinked1' } });
});

test('moved rows point at their new forum', () => {
  const moved = (name: string) =>
    page(name)
      .topics.filter((t) => t.movedToForumId !== null)
      .map((t) => [t.id, t.movedToForumId, t.replyCount, t.viewCount]);
  expect(moved('f28-p1')).toHaveLength(2);
  expect(moved('f28-p1')[0]).toEqual([900000076, 45, null, null]);
  expect(moved('f28-sort-title')).toHaveLength(3);
  expect(moved('f29-p2')).toEqual([[900000189, 25, null, null]]);
});

describe('unread topics', () => {
  const html = fixture('member/forum-unread.html');
  const unreadIn = (text: string) => parseForum(text, 0).topics.filter((topic) => topic.unread);
  const firstUnreadLink = (id: number) => `https://forum.ge/?f=29&showtopic=${id}&view=getnewpost`;
  const FIRST = 900001014;
  const rowOf = (id: number) =>
    html.slice(html.indexOf(`Topic Entry ${id} -->`)).split('<!-- End')[0];
  // The status icon comes first in a row.
  const withIcon = (row: string, icon: string) => row.replace(/f_\w+(?=\.gif)/, icon);
  const withoutLink = (row: string) => row.replace(/<a href='[^']*view=getnewpost'>.*?<\/a>/, '');
  const change = (row: string) => html.replace(rowOf(FIRST), () => row);

  test('are those with the icon and the link of new posts', () => {
    const { topics } = parseForum(html, 0);
    expect(topics).toHaveLength(40);
    expect(unreadIn(html).map(({ id, title, firstUnreadUrl }) => [id, title !== '', firstUnreadUrl])).toEqual(
      [900001014, 900001015, 900001016].map((id) => [id, true, firstUnreadLink(id)]),
    );
    expect(topics.filter((topic) => topic.pinned)).toHaveLength(7);
    expect(topics.some((topic) => topic.locked && !topic.unread)).toBe(true);
  });

  test.each([
    ['f_norm', true],
    ['f_norm_no', false],
    ['f_hot', true],
    ['f_hot_no', false],
    ['f_poll', true],
    ['f_poll_no', false],
    ['f_closed', false],
    ['f_moved', false],
  ])('a row with only the icon %s: %s', (icon, unread) => {
    const topics = parseForum(change(withIcon(withoutLink(rowOf(FIRST)), icon)), 0).topics;
    expect(topics.find(({ id }) => id === FIRST)).toMatchObject({ unread, firstUnreadUrl: null });
  });

  test('a closed topic is unread when the forum links to its first unread post', () => {
    expect(unreadIn(change(withIcon(rowOf(FIRST), 'f_closed')))[0]).toMatchObject({
      id: FIRST,
      locked: true,
      firstUnreadUrl: firstUnreadLink(FIRST),
    });
  });

  test('moved, closed and read topics of a member are not unread', () => {
    const { topics } = parseForum(fixture('member/forum.html'), 0);
    expect(topics.some((topic) => topic.movedToForumId !== null)).toBe(true);
    expect(topics.some((topic) => topic.locked)).toBe(true);
    expect(topics.some((topic) => topic.unread)).toBe(false);
  });

  test('a guest has none, though the polls have the icon of unread ones', () => {
    const guest = fixture('forum/f29-p1.html');
    expect(parseForum(guest, 0).topics.filter((topic) => topic.poll)).toHaveLength(1);
    expect(guest.match(/f_poll\.gif/g)).toHaveLength(2);
    expect(unreadIn(guest)).toEqual([]);
  });
});

test('subforum blocks', () => {
  const { subforums } = page('f28-p1');
  expect(subforums.map((f) => f.id)).toEqual([64, 63, 37, 65, 13, 67]);
  expect(subforums[1]).toEqual({
    id: 63,
    name: 'RPG, STRATEGY & ADVENTURE',
    description: 'როლური, სტრატეგიული და სათავგადასავლო თამაშები',
    topicCount: 1961,
    postCount: 317715,
    subforums: [],
    lastPost: {
      topicId: 900000042,
      topicTitle: 'Kqrjym & Exwxd Bocewp',
      author: { id: 9000058, name: 'user58' },
      date: Date.parse('2026-12-25T09:00:00Z'),
    },
    redirect: null,
  });
  expect(page('f29-p1').subforums).toMatchObject([{ id: 86, description: null, topicCount: 3554 }]);
  expect(page('f48').subforums).toHaveLength(5);
  expect(page('f24-p1').subforums).toEqual([]);
});

test('forum and breadcrumbs', () => {
  const { forum, breadcrumbs } = page('f85-empty');
  expect(forum).toEqual({ id: 85, name: 'სელფი მობაილი FAQ' });
  expect(breadcrumbs.map((b) => [b.kind, b.id])).toEqual([
    ['home', null],
    ['category', 17],
    ['forum', 22],
    ['forum', 85],
  ]);
});

test('error and foreign pages throw', () => {
  expect(() => page('f45')).toThrow(expect.objectContaining({ kind: 'no_permission' }));
  expect(() => page('f999999')).toThrow(expect.objectContaining({ kind: 'not_found' }));
  expect(() => parseForum(fixture('home/home.html'), 0)).toThrow(expect.objectContaining({ kind: 'parse' }));
});
