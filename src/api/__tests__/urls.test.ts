import {
  categoryUrl,
  forumUrl,
  homeUrl,
  lastPageOffset,
  parseForumLink,
  profileUrl,
  topicUrl,
} from '../index';
import { forumPageUrl, topicPageUrl } from '../urls';

const S = 's=0123456789abcdef0123456789abcdef';

test('canonical urls', () => {
  expect(homeUrl()).toBe('https://forum.ge/');
  expect(categoryUrl(36)).toBe('https://forum.ge/?act=SC&c=36');
  expect(forumUrl(29)).toBe('https://forum.ge/?showforum=29');
  expect(forumUrl(29, 40)).toBe('https://forum.ge/?showforum=29&st=40');
  expect(topicUrl(5)).toBe('https://forum.ge/?showtopic=5');
  expect(topicUrl(5, 15)).toBe('https://forum.ge/?showtopic=5&st=15');
  expect(profileUrl(7)).toBe('https://forum.ge/?showuser=7');
});

test('request urls', () => {
  expect(forumPageUrl(29)).toBe(
    'https://forum.ge/?showforum=29&prune_day=100&sort_key=last_post&sort_by=Z-A&st=0',
  );
  expect(forumPageUrl(29, { offset: 85, sortKey: 'title', sortDirection: 'asc' })).toBe(
    'https://forum.ge/?showforum=29&prune_day=100&sort_key=title&sort_by=A-Z&st=80',
  );
  expect(topicPageUrl(5, 31)).toBe('https://forum.ge/?showtopic=5&st=30');
  expect(topicPageUrl(5, -15)).toBe('https://forum.ge/?showtopic=5&st=0');
  expect(topicPageUrl(5, NaN)).toBe('https://forum.ge/?showtopic=5&st=0');
});

test.each([
  [0, 15, 0],
  [1, 15, 0],
  [15, 15, 0],
  [16, 15, 15],
  [1328, 15, 1320],
  [620, 40, 600],
])('lastPageOffset(%i, %i) is %i', (total, perPage, offset) => {
  expect(lastPageOffset(total, perPage)).toBe(offset);
});

const topic = (id: number, offset = 0, postId: number | null = null) => ({ kind: 'topic', id, offset, postId });

test.each<[string, unknown]>([
  ['https://forum.ge/?showtopic=5', topic(5)],
  ['http://www.forum.ge/index.php?showtopic=5&st=30', topic(5, 30)],
  [`https://forum.ge/?${S}&amp;f=29&amp;showtopic=5&amp;st=15`, topic(5, 15)],
  ['//forum.ge/?f=103&showtopic=5&st=0', topic(5)],
  ['/?showtopic=5', topic(5)],
  ['index.php?showtopic=5', topic(5)],
  ['https://forum.ge/?act=ST&f=73&t=5', topic(5)],
  ['https://forum.ge/?showtopic=5&amp;view=findpost&amp;p=77', topic(5, 0, 77)],
  ['https://forum.ge/?showtopic=5&st=15#entry88', topic(5, 15, 88)],
  ['https://forum.ge/?showforum=29', { kind: 'forum', id: 29, offset: 0 }],
  [`https://forum.ge/?${S}&showforum=29&prune_day=100&st=80`, { kind: 'forum', id: 29, offset: 80 }],
  ['https://forum.ge/?act=SF&f=29', { kind: 'forum', id: 29, offset: 0 }],
  ['https://forum.ge/?showforum=40', { kind: 'category', id: 36 }],
  ['https://forum.ge/?c=36', { kind: 'category', id: 36 }],
  ['https://forum.ge/?act=SC&amp;c=17', { kind: 'category', id: 17 }],
  ['https://forum.ge/?showuser=5', { kind: 'profile', id: 5 }],
  [`http://www.forum.ge/index.php?${S}&amp;showuser=5&amp;x=1`, { kind: 'profile', id: 5 }],
  ['https://forum.ge', { kind: 'home' }],
  ['https://forum.ge/index.php', { kind: 'home' }],
  [`https://forum.ge/?${S}&amp;act=idx`, { kind: 'home' }],
  [`https://forum.ge/?${S}`, { kind: 'home' }],
  ['https://forum.ge/?act=Login&CODE=00', null],
  ['https://forum.ge/?act=Print&client=printer&f=29&t=5', null],
  ['https://forum.ge/?act=Post&f=29&t=5', null],
  ['https://forum.ge/?act=Msg&CODE=02&showuser=5', null],
  ['https://forum.ge/?showuser=', null],
  ['https://example.com/?showuser=5', null],
  ['https://img.forum.ge/attach/post-1.jpg', null],
  ['https://forum.ge/avatars/av-1.jpg', null],
  ['https://forum.ge.evil.com/?showtopic=5', null],
  ['https://example.com/?showtopic=5', null],
  ['https://example.com/?u=https://forum.ge/?showtopic=5', null],
  ['javascript:void(0)', null],
  ['#top', null],
  ['', null],
])('parseForumLink(%s)', (href, expected) => {
  expect(parseForumLink(href)).toEqual(expected);
});
