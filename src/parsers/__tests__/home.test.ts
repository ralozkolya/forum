import type { ForumSummary } from '@/models/types';

import { detectErrorPage } from '../errorPage';
import { parseCategory, parseHome } from '../home';
import { fixture } from '../../../fixtures/load';

const home = parseHome(fixture('home/home.html'));
const forums = home.categories.flatMap((category) => category.forums);
const byId = (id: number) => forums.find((forum) => forum.id === id) as ForumSummary;

test('finds every category, forum and subforum', () => {
  expect(home.categories.map((c) => [c.id, c.name, c.forums.length])).toEqual([
    [16, 'საერთო ფორუმი', 3],
    [35, 'თემატური ფორუმი', 21],
    [17, 'ტექნიკური კონფერენცია', 13],
  ]);
  expect(forums).toHaveLength(37);
  expect(forums.flatMap((forum) => forum.subforums)).toHaveLength(64);
});

test('reads one forum completely', () => {
  expect(byId(20)).toEqual({
    id: 20,
    name: 'ქალი და მამაკაცი',
    description: 'სიყვარული და რომანტიკა',
    topicCount: 18004,
    postCount: 3237189,
    subforums: [{ id: 6, name: 'სექსი' }],
    lastPost: {
      topicId: 900000360,
      topicTitle: 'რბტწეჩე რწჭბწბ ხჩთკ FRMPCI?',
      author: { id: 9000167, name: 'user167' },
      date: Date.parse('2026-12-28T18:19:00Z'),
    },
    redirect: null,
  });
});

test('forum 40 redirects to category 36', () => {
  expect(byId(40)).toMatchObject({
    redirect: { kind: 'category', id: 36 },
    description: null,
    topicCount: null,
    postCount: null,
    lastPost: null,
  });
  expect(byId(40).subforums).toHaveLength(6);
  expect(forums.filter((forum) => forum.redirect)).toHaveLength(1);
});

test('keeps subforum lists and their labels out of descriptions', () => {
  expect(byId(29).description).toBe('საქართველოს პოლიტიკა და საზოგადოება');
  expect(byId(36).description).toBe('პოეზია, მხატვრობა, კინო და თეატრი');
  expect(byId(28).description).toBe('კომპიუტერული თამაშები');
  expect(byId(43).description).toBeNull();
  expect(byId(51).description).toBeNull();
  expect(byId(15).description).toBeNull();
});

test.each([
  [35, 21],
  [17, 13],
  [36, 6],
])('category %i has %i forums', (id, count) => {
  const category = parseCategory(fixture(`home/cat${id}.html`), id);
  expect(category.id).toBe(id);
  expect(category.forums).toHaveLength(count);
});

test('parses the variant served to a client with a cookie', () => {
  expect(parseHome(fixture('home/home-cookie.html')).categories.map((c) => c.id)).toEqual([16, 35, 17]);
});

test('rejects pages without the expected categories', () => {
  expect(() => parseHome('<html><body>nope</body></html>')).toThrow(expect.objectContaining({ kind: 'parse' }));
  expect(() => parseCategory(fixture('home/cat35.html'), 36)).toThrow(expect.objectContaining({ kind: 'parse' }));
});

test('maps site error pages to kinds', () => {
  expect(detectErrorPage(fixture('home/home.html'))).toBeNull();
  expect(detectErrorPage(fixture('forum/f45.html'))?.kind).toBe('no_permission');
  expect(detectErrorPage(fixture('forum/f999999.html'))?.kind).toBe('not_found');
  const other = detectErrorPage(
    '<title>ფორუმის შეტყობინება</title><div class="tablefill"><span class="postcolor">Board &amp; offline</span></div>',
    'https://forum.ge/',
  );
  expect(other).toMatchObject({ kind: 'site_message', message: 'Board & offline', url: 'https://forum.ge/' });
});
