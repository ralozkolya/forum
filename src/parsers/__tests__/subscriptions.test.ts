import { guestHome } from '@/lib/testing/forumAccount';
import { emptyFolderPage, inboxPage } from '@/lib/testing/messagesSite';
import {
  alreadySubscribedPage,
  noSectionsPage,
  noSubscriptionsPage,
  OLD_TOPIC,
  OTHER_SECTION,
  READ_SECTION,
  READ_TOPIC,
  REFUSAL,
  sectionsPage,
  subscribedPage,
  subscriptionRefusedPage,
  subscriptionsPage,
  TRACK_LINK,
  TRACK_SECTION_LINK,
  UNREAD_SECTION,
  UNREAD_TOPIC,
  UNSUBSCRIBE_URL,
  untrackSectionLink,
} from '@/lib/testing/subscriptionsSite';

import { fixture } from '../../../fixtures/load';
import { setShownUtcOffset } from '../dates';
import { parseForum } from '../forum';
import {
  isAlreadySubscribed,
  isSubscriptionAdded,
  parseSectionSubscriptions,
  parseSubscriptions,
} from '../subscriptions';
import { parseTopic } from '../topic';

const FORM = {
  action: UNSUBSCRIBE_URL,
  hidden: [
    ['act', 'UserCP'],
    ['CODE', '27'],
  ],
};

afterEach(() => setShownUtcOffset());

describe('the list', () => {
  test('has the form and what the forum shows of each topic', () => {
    expect(parseSubscriptions(subscriptionsPage())).toEqual({
      form: FORM,
      topics: [
        {
          ...UNREAD_TOPIC,
          forumId: 103,
          sectionName: 'Android Club',
          lastPostAt: Date.UTC(2026, 2, 5, 10, 5),
          lastPosterName: 'user592',
          lastPageOffset: 975,
          unread: true,
          firstUnreadUrl: null,
        },
        {
          ...READ_TOPIC,
          forumId: 103,
          sectionName: 'Android Club',
          lastPostAt: Date.UTC(2026, 1, 28, 19, 50),
          lastPosterName: 'user763',
          lastPageOffset: 0,
          unread: false,
          firstUnreadUrl: null,
        },
        {
          ...OLD_TOPIC,
          forumId: 27,
          sectionName: 'WWW',
          lastPostAt: Date.UTC(2020, 0, 4, 5, 30),
          lastPosterName: 'user592',
          lastPageOffset: 30,
          unread: false,
          firstUnreadUrl: null,
        },
      ],
    });
  });

  test('has its times in the time zone of the member', () => {
    setShownUtcOffset(60);
    expect(parseSubscriptions(subscriptionsPage()).topics[0].lastPostAt).toBe(
      Date.UTC(2026, 2, 5, 13, 5),
    );
  });

  test('can be empty', () => {
    expect(parseSubscriptions(noSubscriptionsPage())).toEqual({ form: FORM, topics: [] });
  });

  test('names a last poster without a profile', () => {
    const page = subscriptionsPage().replace(/<a href='[^']*MID=9000592'>user592<\/a>/, 'guest one');
    expect(parseSubscriptions(page).topics[0].lastPosterName).toBe('guest one');
  });

  test('is not read from another page', () => {
    expect(() => parseSubscriptions(guestHome())).toThrow();
    expect(() => parseSubscriptions(inboxPage())).toThrow();
    expect(() => parseSubscriptions(emptyFolderPage())).toThrow();
    expect(() => parseSubscriptions(subscriptionRefusedPage())).toThrow(REFUSAL);
  });
});

describe('the list of sections', () => {
  test('has what the forum shows of each section', () => {
    const general = 'საერთო ფორუმი';
    const computers = 'Internet & computers';
    expect(parseSectionSubscriptions(sectionsPage())).toEqual(
      [
        { ...UNREAD_SECTION, categoryName: general, unread: true },
        { ...READ_SECTION, categoryName: general, unread: false },
        { ...OTHER_SECTION, categoryName: computers, unread: false },
      ].map((section) => ({ ...section, unsubscribeUrl: untrackSectionLink(section.id) })),
    );
  });

  test('are read from a page where a topic title opens a script and is cut short', () => {
    const page = sectionsPage().replace('>მოკლე სათაური</a>', '><script>(function(){var _=f...</a>');
    expect(page).not.toBe(sectionsPage());
    expect(parseSectionSubscriptions(page)).toEqual(parseSectionSubscriptions(sectionsPage()));
  });

  test('can be empty', () => {
    expect(parseSectionSubscriptions(noSectionsPage())).toEqual([]);
  });

  test('is not read from another page', () => {
    for (const page of [guestHome(), subscriptionsPage(), noSubscriptionsPage(), inboxPage()]) {
      expect(() => parseSectionSubscriptions(page)).toThrow(/Could not recognise/);
    }
    expect(() => parseSectionSubscriptions(subscriptionRefusedPage())).toThrow(REFUSAL);
    expect(() => parseSubscriptions(sectionsPage())).toThrow();
  });
});

test('each answer to a subscription is known from the others', () => {
  const pages = [subscribedPage(), alreadySubscribedPage(), subscriptionRefusedPage(), guestHome()];
  expect(pages.map(isSubscriptionAdded)).toEqual([true, false, false, false]);
  expect(pages.map(isAlreadySubscribed)).toEqual([false, true, false, false]);
});

describe('the link that subscribes to a topic', () => {
  const page = () => fixture('member/topic-poll.html');

  test('is that of the topic, not of its forum', () => {
    expect(parseTopic(page(), 0).trackUrl).toBe(TRACK_LINK);
  });

  test('is not taken from below the first post', () => {
    const [top, ...posts] = page().split(/(?=<!--Begin Msg Number )/);
    const without = [top.replace(/act=Track/g, 'act=x'), ...posts].join('');
    expect(without).toContain('act=Track');
    expect(parseTopic(without, 0).trackUrl).toBeNull();
  });
});

test('a section’s page has the link that subscribes to it, but not for a guest', () => {
  expect(parseForum(fixture('member/forum.html'), 0).trackUrl).toBe(TRACK_SECTION_LINK);
  expect(parseForum(fixture('forum/f28-p1.html'), 0).trackUrl).toBeNull();
});
