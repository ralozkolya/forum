import { MEMBER } from '@/lib/testing/forumAccount';
import {
  alreadySubscribedPage,
  installSubscriptionsSite,
  noSectionsPage,
  noSubscriptionsPage,
  READ_SECTION,
  REFUSAL,
  SECTIONS_URL,
  sectionsPage,
  subscriptionRefusedPage,
  SUBSCRIPTIONS_URL,
  subscriptionsPage,
  TRACK_LINK,
  TRACK_SECTION_LINK,
  UNREAD_TOPIC,
  UNSUBSCRIBE_URL,
  untrackSectionLink,
} from '@/lib/testing/subscriptionsSite';
import type { SubscriptionForm } from '@/models/types';
import { parseSubscriptions } from '@/parsers/subscriptions';

import { trackPage } from '../actionUrl';
import { memberSession } from '../memberSession';
import { browserSession } from '../session';
import {
  fetchSubscriptions,
  subscribe,
  unsubscribe,
  unsubscribeFromSection,
} from '../subscriptions';

const HOME = 'https://forum.ge/';
const FAILED = { kind: 'failed' };
const BLOCKED = { kind: 'blocked', url: HOME, afterVerification: false };
const ID = UNREAD_TOPIC.subscriptionId;
const FORM = parseSubscriptions(subscriptionsPage()).form;
const SECTION = {
  ...READ_SECTION,
  categoryName: '',
  unread: false,
  unsubscribeUrl: untrackSectionLink(READ_SECTION.id),
};
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installSubscriptionsSite>;

const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));

beforeEach(async () => {
  await browserSession.clear();
  await signIn(MEMBER);
  site = installSubscriptionsSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the list', () => {
  test('is asked for with topics of any age, and with the sections', async () => {
    await expect(fetchSubscriptions()).resolves.toMatchObject({
      form: FORM,
      topics: { length: 3 },
      sections: { length: 3 },
    });
    expect(site.requests).toEqual([
      { url: SUBSCRIPTIONS_URL, method: 'POST', body: 'datecut=1000', redirect: 'error' },
      { url: SECTIONS_URL, method: 'GET', body: null, redirect: 'error' },
    ]);
  });

  test.each(['list', 'sections'] as const)('fails when the page of its %s does', async (page) => {
    site[page] = subscriptionRefusedPage();
    await expect(fetchSubscriptions()).rejects.toMatchObject({ message: REFUSAL });
    site[page] = new Error('offline');
    await expect(fetchSubscriptions()).rejects.toMatchObject({ kind: 'network' });
  });
});

describe('subscribing', () => {
  describe.each([
    ['topic', TRACK_LINK],
    ['section', TRACK_SECTION_LINK],
  ])('to a %s', (_, link) => {
    test('follows its link once, and nothing it leads to', async () => {
      await expect(subscribe(link)).resolves.toEqual({ kind: 'subscribed' });
      expect(site.requests).toEqual([{ url: link, method: 'GET', body: null, redirect: 'manual' }]);
    });

    test('tells when the member was subscribed already', async () => {
      site.track = alreadySubscribedPage();
      await expect(subscribe(link)).resolves.toEqual({ kind: 'already' });
    });

    test('passes on another refusal', async () => {
      site.track = subscriptionRefusedPage();
      await expect(subscribe(link)).resolves.toEqual({ kind: 'refused', message: REFUSAL });
    });
  });

  test.each([
    ['an unknown page', '<html></html>'],
    ['no connection', new Error('offline')],
  ])('fails with %s', async (_, answer) => {
    site.track = answer;
    await expect(subscribe(TRACK_LINK)).resolves.toEqual(FAILED);
    expect(site.requests).toHaveLength(1);
  });

  test('a browser check leads to the home page, never to the link', async () => {
    site.challenge = () => true;
    await expect(subscribe(TRACK_LINK)).resolves.toEqual(BLOCKED);
  });

  test('knows the link with a session id', () => {
    const link = 'https://forum.ge/?s=0123abcd&act=Track&f=28&t=5';
    expect(trackPage(link)).toBe(link);
  });

  test.each([
    'https://example.com/?act=Track&f=28&t=5',
    'http://forum.ge/?act=Track&f=28&t=5',
    'https://forum.ge.example.com/?act=Track&f=28&t=5',
    'https://example.com/?act=Track&f=28&type=forum',
    'https://forum.ge/?act=Track&f=28&type=topic',
    'https://forum.ge/?act=Track&f=28&t=5&type=forum',
    'https://forum.ge/?act=Track&f=all&type=forum',
    'https://forum.ge/?act=Track&f=28',
    'https://forum.ge/?act=Track&f=28&t=5&act=Msg',
    'https://forum.ge/?act=Msg&CODE=05&MSID=5&VID=in',
    '',
  ])('refuses %s without a request', async (link) => {
    await expect(subscribe(link)).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });
});

describe('unsubscribing', () => {
  test('sends the forum’s form with the one subscription', async () => {
    await expect(unsubscribe(FORM, ID)).resolves.toEqual({ kind: 'unsubscribed' });
    expect(site.requests).toEqual([
      {
        url: UNSUBSCRIBE_URL,
        method: 'POST',
        body: `act=UserCP&CODE=27&id-${ID}=yes`,
        redirect: 'manual',
      },
    ]);
  });

  test('is done when the answer is the list without it', async () => {
    site.unsubscribe = noSubscriptionsPage();
    await expect(unsubscribe(FORM, ID)).resolves.toEqual({ kind: 'unsubscribed' });
    site.unsubscribe = subscriptionsPage();
    await expect(unsubscribe(FORM, ID)).resolves.toEqual(FAILED);
  });

  test.each([
    ['a redirect elsewhere', { status: 302, headers: { location: HOME }, html: '' }],
    ['an unknown page', '<html></html>'],
    ['no connection', new Error('offline')],
  ])('fails with %s', async (_, answer) => {
    site.unsubscribe = answer;
    await expect(unsubscribe(FORM, ID)).resolves.toEqual(FAILED);
    expect(site.requests).toHaveLength(1);
  });

  test('passes on a refusal and a browser check', async () => {
    site.unsubscribe = subscriptionRefusedPage();
    await expect(unsubscribe(FORM, ID)).resolves.toEqual({ kind: 'refused', message: REFUSAL });
    site.challenge = () => true;
    await expect(unsubscribe(FORM, ID)).resolves.toEqual(BLOCKED);
  });

  test.each<[string, SubscriptionForm]>([
    ['to another site', { ...FORM, action: 'https://example.com/?' }],
    ['without encryption', { ...FORM, action: 'http://forum.ge/?' }],
    ['of another part of the forum', { ...FORM, hidden: [['act', 'Msg'], ['CODE', '27']] }],
    ['for something else', { ...FORM, hidden: [['act', 'UserCP'], ['CODE', '28']] }],
  ])('refuses a form %s without a request', async (_, form) => {
    await expect(unsubscribe(form, ID)).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });
});

describe('unsubscribing from a section', () => {
  test('follows the link of its row once, and not where it leads', async () => {
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual({ kind: 'unsubscribed' });
    expect(site.requests).toEqual([
      { url: SECTION.unsubscribeUrl, method: 'GET', body: null, redirect: 'manual' },
    ]);
  });

  test('is done when the answer is the list without it', async () => {
    site.unsubscribeSection = noSectionsPage();
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual({ kind: 'unsubscribed' });
    site.unsubscribeSection = sectionsPage();
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual(FAILED);
  });

  test.each([
    ['a redirect elsewhere', { status: 302, headers: { location: HOME }, html: '' }],
    ['a redirect to the topics', { status: 302, headers: { location: SUBSCRIPTIONS_URL }, html: '' }],
    ['an unknown page', '<html></html>'],
    ['no connection', new Error('offline')],
  ])('fails with %s', async (_, answer) => {
    site.unsubscribeSection = answer;
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual(FAILED);
    expect(site.requests).toHaveLength(1);
  });

  test('passes on a refusal and a browser check', async () => {
    site.unsubscribeSection = subscriptionRefusedPage();
    const refused = { kind: 'refused', message: REFUSAL };
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual(refused);
    site.challenge = () => true;
    await expect(unsubscribeFromSection(SECTION)).resolves.toEqual(BLOCKED);
  });

  test.each([
    'https://forum.ge/?act=UserCP&CODE=51&f=all',
    'https://forum.ge/?act=UserCP&CODE=51&f=19&f=all',
    'https://forum.ge/?act=UserCP&CODE=51&f=191',
    'https://forum.ge/?act=UserCP&CODE=51&f=25',
    'https://forum.ge/?act=UserCP&CODE=51&f=',
    'https://forum.ge/?act=UserCP&CODE=52&f=19',
    'https://example.com/?act=UserCP&CODE=51&f=19',
    'http://forum.ge/?act=UserCP&CODE=51&f=19',
    '',
  ])('refuses %s without a request', async (unsubscribeUrl) => {
    const section = { ...SECTION, unsubscribeUrl };
    await expect(unsubscribeFromSection(section)).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });
});

test('a guest’s press requests nothing', async () => {
  await signIn(null);
  await expect(subscribe(TRACK_LINK)).resolves.toEqual(FAILED);
  await expect(unsubscribe(FORM, ID)).resolves.toEqual(FAILED);
  await expect(unsubscribeFromSection(SECTION)).resolves.toEqual(FAILED);
  expect(site.requests).toEqual([]);
});
