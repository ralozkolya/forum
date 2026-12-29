import { AUTHOR, listPage, reportPage, reportSentPage, topicPage, toggleUrl } from '@/lib/testing/moderationSite';

import { fixture } from '../../../fixtures/load';
import { parseIgnoredMembers, parseReportForm } from '../moderation';
import { parseTopic } from '../topic';

describe('posts', () => {
  test('carry the links a member gets', () => {
    const { posts } = parseTopic(topicPage(), 0);
    expect(posts).toHaveLength(15);
    for (const { author, id, ignored, ignoreUrl, reportUrl } of posts) {
      expect(ignoreUrl).toBe(toggleUrl(author.id!));
      expect(reportUrl).toBe(`https://forum.ge/?act=report&f=28&t=900000488&p=${id}&st=0`);
      expect(ignored).toBe(false);
    }
  });

  test('have no links for a guest', () => {
    for (const { ignored, ignoreUrl, reportUrl } of parseTopic(fixture('topic/poll.html'), 0).posts) {
      expect([ignoreUrl, reportUrl, ignored]).toEqual([null, null, false]);
    }
  });

  test('of ignored members are marked and otherwise complete', () => {
    const other = parseTopic(topicPage(), 0).posts[1].author.id!;
    const before = parseTopic(topicPage(), 0).posts;
    const { posts } = parseTopic(topicPage([AUTHOR.id, other]), 0);
    expect(posts.filter(({ ignored }) => ignored).map(({ number }) => number)).toEqual([1, 2, 4, 6]);
    expect(posts.map((post) => ({ ...post, ignored: false }))).toEqual(before);
  });

  test('do not take a link from their own text', () => {
    const html = topicPage().replace(
      /(<!-- THE POST \d+ -->\s*<div class='postcolor'>)/g,
      "$1<a href='https://forum.ge/?act=ignore&topic=5'>x</a><a href='https://forum.ge/?act=report&t=5'>x</a>",
    );
    const [post] = parseTopic(html, 0).posts;
    expect(post.ignoreUrl).toBe(toggleUrl(AUTHOR.id));
    expect(post.reportUrl).toContain('&f=28&');
  });
});

describe('the list of ignored members', () => {
  test('has the name, details and link of each', () => {
    expect(parseIgnoredMembers(fixture('member/ignored.html'))).toEqual([
      { ...AUTHOR, joined: Date.UTC(2012, 3, 27), postCount: 4170, toggleUrl: toggleUrl(AUTHOR.id) },
    ]);
    expect(parseIgnoredMembers(listPage([9000001, 9000002])).map(({ id, name }) => [id, name])).toEqual([
      [9000001, 'user1'],
      [9000002, 'user2'],
    ]);
  });

  test('does without a readable date and count', () => {
    const html = listPage([AUTHOR.id]).replace('2012-04-27', '0000-00-00').replace('4170', '');
    expect(parseIgnoredMembers(html)).toMatchObject([{ joined: null, postCount: null }]);
  });

  test('can be empty, unlike any other page without members', () => {
    expect(parseIgnoredMembers(fixture('member/ignored-none.html'))).toEqual([]);
    expect(() => parseIgnoredMembers(fixture('member/home.html'))).toThrow('Could not recognise');
  });
});

describe('the report form', () => {
  const ACTION = 'https://forum.ge/?act=report&send=1&f=28&t=900000488&p=990000150&st=0';

  test('has an action and a field for the message', () => {
    expect(parseReportForm(reportPage())).toEqual({
      action: ACTION,
      hidden: [],
      messageField: 'message',
      maxLength: null,
    });
  });

  test('may get hidden fields and a limit', () => {
    const html = reportPage()
      .replace("<textarea ", '<input type="hidden" name="key" value="a&amp;b"><textarea maxlength="500" ');
    expect(parseReportForm(html)).toMatchObject({ hidden: [['key', 'a&b']], maxLength: 500 });
  });

  test('is not on other pages', () => {
    expect(parseReportForm(reportSentPage())).toBeNull();
    expect(parseReportForm(fixture('member/topic-poll.html'))).toBeNull();
  });
});
