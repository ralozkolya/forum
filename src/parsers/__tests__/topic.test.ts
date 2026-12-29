import { parseTopic } from '../topic';
import { fixture, idsIn } from '../../../fixtures/load';

const page = (name: string, offset = 0) => parseTopic(fixture(`topic/${name}.html`), offset);

test.each([
  ['android', 0, 15],
  ['long-p1', 0, 15],
  ['long-p2', 15, 15],
  ['long-last', 1320, 8],
  ['maybe-poll', 0, 15],
  ['movies', 0, 15],
  ['old-code', 0, 15],
  ['old-prog', 0, 15],
  ['poll', 0, 15],
  ['short', 0, 10],
])('%s contains exactly the posts the page announces', (name, offset, count) => {
  const html = fixture(`topic/${name}.html`);
  const { posts } = parseTopic(html, offset);
  expect(posts.map((p) => p.id)).toEqual(idsIn(html, /<!--Begin Msg Number (\d+)-->/g));
  expect(posts.map((p) => p.number)).toEqual(Array.from({ length: count }, (_, i) => offset + i + 1));
  for (const post of posts) {
    expect(post.body.length).toBeGreaterThan(0);
    expect(post.date).not.toBeNull();
    expect(post.author.id).toEqual(expect.any(Number));
    expect(post.author.name).not.toBe('');
    expect(post.author.group).not.toBeNull();
    expect(post.author.postCount).not.toBeNull();
    expect(post.author.joined).toMatch(/^\d{1,2}-[A-Z][a-z]+ \d{2}$/);
  }
  expect(posts.filter((p) => p.edited)).toHaveLength(idsIn(html, /has been edited by <b>/g).length);
});

test('pagination', () => {
  expect(page('long-p1').pagination).toEqual({
    offset: 0,
    perPage: 15,
    totalItems: 1328,
    currentPage: 1,
    totalPages: 89,
  });
  expect(page('long-p2', 15).pagination.currentPage).toBe(2);
  const last = page('long-last', 1320);
  expect(last.pagination).toMatchObject({ currentPage: 89, totalPages: 89 });
  expect(last.posts.map((p) => p.number)).toEqual([1321, 1322, 1323, 1324, 1325, 1326, 1327, 1328]);
  expect(page('short').pagination).toMatchObject({ totalItems: 10, currentPage: 1, totalPages: 1 });
});

test('topic info and breadcrumbs', () => {
  const { topic, breadcrumbs } = page('movies');
  expect(topic).toEqual({
    id: 900000361,
    title: 'აზპხ წღოშთე "ყცნე კიქეღ..." Hbt. 92',
    description: 'ყუსტშა ქპქჯ ლშსზჟყღ ჩწშუუფჭჰრ',
    forumId: 73,
  });
  expect(breadcrumbs.map((b) => [b.kind, b.id])).toEqual([
    ['home', null],
    ['category', 35],
    ['forum', 36],
    ['forum', 73],
  ]);
  expect(page('short').topic.description).toBeNull();
});

test('poll', () => {
  expect(page('poll').poll).toEqual({
    question: 'ხპჰგდ ისრყ ზუქგძუეზჭაჩძწ ჩლკო ეთრრხოელათირ? - თაპქნჰდხჭა კეფრ',
    options: [
      { text: '37 რგთმსძჯძო', votes: 237, percent: 82.01, value: null },
      { text: '2 ლგყწაინ', votes: 52, percent: 17.99, value: null },
    ],
    totalVotes: 289,
    voteForm: null,
  });
  expect(page('maybe-poll').poll).toBeNull();
});

test('a poll is read from later pages too', () => {
  const { pagination, poll } = page('poll', 15);
  expect(pagination.offset).toBe(15);
  expect(poll).toEqual(page('poll').poll);
});

test('a poll the member has not voted in is a vote form without results', () => {
  const { poll, topic } = parseTopic(fixture('member/topic-poll.html'), 0);
  expect(poll).toMatchObject({ question: topic.title, totalVotes: null });
  expect(poll?.options).toHaveLength(13);
  expect(poll?.options[5]).toEqual({ text: 'rafthrks lczrgx', votes: null, percent: null, value: 5 });
  expect(poll?.options.map(({ value }) => value)).toEqual([...Array(13).keys()]);
  expect(poll?.voteForm).toEqual({
    action: 'https://forum.ge/?act=Poll&t=900000488',
    hidden: [],
    vote: ['submit', 'Vote!'],
    nullVote: ['nullvote', 'View Results (Null Vote)'],
  });
});

test('hidden fields of a vote form are kept, but not those that would decide the vote', () => {
  const button = "<input type='submit' name='submit' value='Vote!'";
  const html = fixture('member/topic-poll.html').replace(
    button,
    `<input type="hidden" name="key" value="a&amp;b"><input type="hidden" name="nullvote" value="1">${button}`,
  );
  expect(parseTopic(html, 0).poll?.voteForm?.hidden).toEqual([['key', 'a&b']]);
});

test('a form with an unreadable choice cannot be voted in', () => {
  const html = fixture('member/topic-poll.html').replace(/(name="poll_vote" value=")5"/, '$1x"');
  const { poll } = parseTopic(html, 0);
  expect(poll?.options).toHaveLength(13);
  expect(poll?.voteForm).toBeNull();
});

test('the pages of a member have the same posts and pager as those of a guest', () => {
  const html = fixture('member/topic-last.html');
  const { pagination, posts, topic } = parseTopic(html, 2865);
  expect(posts.map((p) => p.id)).toEqual(idsIn(html, /<!--Begin Msg Number (\d+)-->/g));
  expect(posts[0]).toMatchObject({
    number: 2866,
    date: Date.parse('2025-10-28T09:16:00Z'),
    author: { id: 9000573, name: 'user573', title: 'Crazy Member', group: 'Members' },
  });
  expect(topic.forumId).toBe(28);
  expect(pagination).toEqual({
    offset: 2865,
    perPage: 15,
    totalItems: 2871,
    currentPage: 192,
    totalPages: 192,
  });
});

test('a longer page without a pager is the only page', () => {
  const html = fixture('topic/short.html');
  const [top, ...posts] = html.split(/(?=<!--Begin Msg Number )/);
  const { pagination } = parseTopic([top, ...posts, ...posts].join(''), 0);
  expect(pagination).toMatchObject({ totalItems: 20, currentPage: 1, totalPages: 1 });
});

test('author and edit line', () => {
  const [first, second] = page('poll').posts;
  expect(first.author).toEqual({
    id: 9000236,
    name: 'user236',
    title: 'Wuqab Cpyyo Mzzpqb ++',
    group: 'Moderators',
    avatarUrl: null,
    postCount: 31519,
    joined: '15-January 05',
  });
  expect(first.date).toBe(Date.parse('2018-12-02T09:22:00Z'));
  expect(first.edited).toEqual({ by: 'user236', date: Date.parse('2018-12-02T09:22:00Z') });
  expect(JSON.stringify(first.body)).not.toContain('edited by');
  expect(second.author.avatarUrl).toBe('https://forum.ge/avatars/av-9000075.jpg');
});

test('error and foreign pages throw', () => {
  expect(() => page('invalid')).toThrow(expect.objectContaining({ kind: 'not_found' }));
  expect(() => parseTopic(fixture('home/home.html'), 0)).toThrow(expect.objectContaining({ kind: 'parse' }));
});
