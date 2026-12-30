import { QueryClient } from '@tanstack/react-query';

import { memberSession } from '@/api/memberSession';
import { MEMBER } from '@/lib/testing/forumAccount';
import {
  installSubscriptionsSite,
  noSubscriptionsPage,
  OTHER_SECTION,
  READ_SECTION,
  UNREAD_SECTION,
  UNREAD_TOPIC,
} from '@/lib/testing/subscriptionsSite';

import { reloadSubscriptions, removeSubscription, subscriptionsOptions } from '../subscriptions';

const realFetch = globalThis.fetch;
const options = subscriptionsOptions(MEMBER.id);
let site: ReturnType<typeof installSubscriptionsSite>;
let client: QueryClient;

const ids = () => client.getQueryData(options.queryKey)?.topics.map(({ id }) => id);

/** Requests the list, whose answer waits for the returned function. */
async function startLoading() {
  let release = () => {};
  const asked = site.lists();
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  const loading = client.prefetchQuery({ ...options, staleTime: 0 });
  while (site.lists() === asked) await new Promise((resolve) => setTimeout(resolve, 0));
  site.gate = Promise.resolve();
  return async () => {
    release();
    await loading;
  };
}

beforeEach(async () => {
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installSubscriptionsSite();
  client = new QueryClient();
});
afterEach(async () => {
  client.clear();
  globalThis.fetch = realFetch;
  await memberSession.transition(() => memberSession.set(null));
});

test('an answer to a request from before a change does not undo it', async () => {
  await client.prefetchQuery(options);
  let finish = await startLoading();
  await removeSubscription(client, 'topics', UNREAD_TOPIC.id);
  await finish();
  expect(ids()).toHaveLength(2);
  expect(ids()).not.toContain(UNREAD_TOPIC.id);

  finish = await startLoading();
  site.list = noSubscriptionsPage();
  await reloadSubscriptions(client);
  await finish();
  expect(ids()).toEqual([]);
  expect(site.lists()).toBe(4);
});

test('a section is removed without its page and without touching the topics', async () => {
  await client.prefetchQuery(options);
  const before = client.getQueryData(options.queryKey);
  await removeSubscription(client, 'sections', READ_SECTION.id);
  const after = client.getQueryData(options.queryKey);
  expect(after?.sections.map(({ id }) => id)).toEqual([UNREAD_SECTION.id, OTHER_SECTION.id]);
  expect(after).toEqual({ ...before, sections: after?.sections });
  expect(site.lists()).toBe(1);
});

test('nothing is made up for a list that was never loaded', async () => {
  await removeSubscription(client, 'sections', READ_SECTION.id);
  expect(client.getQueryData(options.queryKey)).toBeUndefined();
});

test('a reload that fails leaves the list to be asked for again', async () => {
  await client.prefetchQuery(options);
  site.sections = new Error('offline');
  await reloadSubscriptions(client);
  expect(ids()).toHaveLength(3);
  await client.prefetchQuery(options);
  expect(site.lists()).toBe(3);
});
