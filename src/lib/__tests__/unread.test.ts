import { QueryClient, type InfiniteData } from '@tanstack/react-query';

import type { SearchPageAnswer } from '@/api/search';
import { buildForumPage, buildTopic } from '@/lib/testing/builders';
import { subscriptionsPage, UNREAD_TOPIC } from '@/lib/testing/subscriptionsSite';
import { markTopicRead } from '@/lib/unread';
import type { ForumPage } from '@/models/types';
import { parseSubscriptions } from '@/parsers/subscriptions';

const unread = (id: number) => buildTopic({ id, unread: true, firstUnreadUrl: `link ${id}` });
const list = (...pages: ForumPage[]): InfiniteData<ForumPage, number> => ({
  pages,
  pageParams: pages.map((_, i) => i * 40),
});

test('clears the marker of one topic in every list, and touches no other list', () => {
  const client = new QueryClient();
  const byDate = ['forum', 5, 'last_post', 'desc'];
  const byViews = ['forum', 5, 'views', 'desc'];
  const elsewhere = ['forum', 6, 'last_post', 'desc'];
  const found = ['search', 'results', 'url', 0];
  const nothingFound = ['search', 'results', 'other', 0];
  client.setQueryData(byDate, list(buildForumPage([unread(1)]), buildForumPage([unread(2), unread(3)])));
  client.setQueryData(byViews, list(buildForumPage([unread(2)])));
  client.setQueryData(elsewhere, list(buildForumPage([unread(3)])));
  const { pagination } = buildForumPage([]);
  const answer: SearchPageAnswer = {
    kind: 'page',
    page: {
      results: [2, 3].map((id) => ({ type: 'topic', topic: unread(id), forum: null })),
      pagination,
      pagesUrl: null,
    },
  };
  client.setQueryData(found, answer);
  client.setQueryData(nothingFound, { kind: 'nothingFound' });
  const untouched = client.getQueryData(elsewhere);

  markTopicRead(client, 2);

  const unreadOf = (key: unknown[]) =>
    client
      .getQueryData<InfiniteData<ForumPage>>(key)
      ?.pages.flatMap(({ topics }) => topics)
      .filter((topic) => topic.unread && topic.firstUnreadUrl)
      .map(({ id }) => id);
  expect(unreadOf(byDate)).toEqual([1, 3]);
  expect(unreadOf(byViews)).toEqual([]);
  expect(client.getQueryData(elsewhere)).toBe(untouched);
  expect(client.getQueryData(found)).toMatchObject({
    page: {
      results: [
        { topic: { id: 2, unread: false, firstUnreadUrl: null } },
        { topic: { id: 3, unread: true } },
      ],
    },
  });
  expect(client.getQueryData(nothingFound)).toEqual({ kind: 'nothingFound' });
  client.clear();
});

test('clears the marker in the list of subscriptions', () => {
  const client = new QueryClient();
  const key = ['subscriptions', 7];
  const list = parseSubscriptions(subscriptionsPage());
  client.setQueryData(key, list);
  markTopicRead(client, 1);
  expect(client.getQueryData(key)).toBe(list);
  markTopicRead(client, UNREAD_TOPIC.id);
  const [first, ...others] = list.topics;
  expect(client.getQueryData(key)).toEqual({ ...list, topics: [{ ...first, unread: false }, ...others] });
  client.clear();
});
