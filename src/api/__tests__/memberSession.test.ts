import { guestHome, homeShowingTime, MEMBER, memberHome } from '@/lib/testing/forumAccount';

import { parseSiteDate } from '@/parsers/dates';

import { fixture } from '../../../fixtures/load';
import { createMemberSession, memberSession } from '../memberSession';

const KEY = 'member-session';

function setup(stored?: string) {
  const items = new Map(stored === undefined ? [] : [[KEY, stored]]);
  const session = createMemberSession({
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  });
  const ended = jest.fn();
  session.onEnded(ended);
  const see = async (html: string) => {
    session.observe()(html);
    await flush();
  };
  return { items, session, ended, see };
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
const STORED = JSON.stringify(MEMBER);

test('pages set the member and store only the id and name', async () => {
  const { session, items, see, ended } = setup();
  await see(guestHome());
  expect(session.store.get()).toBeNull();
  await see(memberHome());
  expect(session.store.get()).toEqual(MEMBER);
  expect([...items]).toEqual([[KEY, STORED]]);
  expect(ended).not.toHaveBeenCalled();
});

test('the stored member shows before the first page and is confirmed by it', async () => {
  const { session, see, ended } = setup(STORED);
  await session.hydrate();
  expect(session.store.get()).toEqual(MEMBER);
  await see(memberHome());
  expect(session.store.get()).toEqual(MEMBER);
  expect(ended).not.toHaveBeenCalled();
});

test('a session that ended while the app was closed is announced once', async () => {
  const { session, items, see, ended } = setup(STORED);
  await see(guestHome());
  await see(guestHome());
  expect(session.store.get()).toBeNull();
  expect(items.size).toBe(0);
  expect(ended).toHaveBeenCalledTimes(1);
});

test('error pages change nothing', async () => {
  const { session, see, ended } = setup(STORED);
  await see(fixture('forum/f999999.html'));
  expect(session.store.get()).toEqual(MEMBER);
  expect(ended).not.toHaveBeenCalled();
});

test('an explicit sign-out is not announced, nor undone by pages requested before it', async () => {
  const { session, see, ended } = setup(STORED);
  await session.hydrate();
  const before = session.observe();
  await session.transition(async () => {
    await see(guestHome());
    expect(session.store.get()).toEqual(MEMBER);
    await session.set(null);
  });
  before(memberHome());
  await see(guestHome());
  expect(session.store.get()).toBeNull();
  expect(ended).not.toHaveBeenCalled();
});

test('a guest page requested before a sign-in does not end the new session', async () => {
  const { session, ended } = setup();
  const before = session.observe();
  await session.transition(() => session.set(MEMBER));
  before(guestHome());
  await flush();
  expect(session.store.get()).toEqual(MEMBER);
  expect(ended).not.toHaveBeenCalled();
});

test.each(['{', 'null', '[]', '{"id":1}', '{"id":"1","name":"x"}', '{"id":1,"name":""}'])(
  'ignores the damaged stored value %s',
  async (stored) => {
    const { session } = setup(stored);
    await session.hydrate();
    expect(session.store.get()).toBeNull();
  },
);

describe('the number of new messages', () => {
  const homeSaying = (count: number) =>
    memberHome().replace(/\d+(?= ახალი პირ\. გზ\.)/, String(count));

  test('follows the pages, and is never stored', async () => {
    const { session, items, see } = setup();
    await see(homeSaying(3));
    expect(session.newMessages.get()).toBe(3);
    // An error page has no member bar.
    await see(fixture('member/no-permission.html'));
    expect(session.newMessages.get()).toBe(3);
    await see(homeSaying(0));
    expect(session.newMessages.get()).toBe(0);
    await see(homeSaying(2));
    expect([...items]).toEqual([[KEY, STORED]]);
  });

  test('ends with the session', async () => {
    const { session, see } = setup();
    await see(homeSaying(3));
    await see(guestHome());
    expect(session.newMessages.get()).toBe(0);
    await see(homeSaying(3));
    await session.transition(() => session.set(null));
    expect(session.newMessages.get()).toBe(0);
  });

  test('is not taken from a page requested before signing out', async () => {
    const { session, see } = setup();
    await see(memberHome());
    const late = session.observe();
    await session.transition(() => session.set(null));
    await late(homeSaying(3));
    expect(session.newMessages.get()).toBe(0);
  });
});

describe("the member's time zone", () => {
  const NOW = Date.UTC(2026, 11, 29, 13, 9, 40);
  const BERLIN = '29 Dec 2026, 14:09';
  beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(NOW));
  afterEach(async () => {
    jest.restoreAllMocks();
    await memberSession.set(null);
  });

  test('comes from the home page, is stored, and outlives pages that do not tell it', async () => {
    const { session, items, see } = setup();
    await see(homeShowingTime(BERLIN));
    expect(session.store.get()).toEqual({ ...MEMBER, utcOffset: 60 });
    await see(fixture('member/forum.html'));
    expect(session.store.get()).toEqual({ ...MEMBER, utcOffset: 60 });
    const restarted = setup(items.get(KEY));
    await restarted.session.hydrate();
    expect(restarted.session.store.get()).toEqual({ ...MEMBER, utcOffset: 60 });
  });

  test('is not taken from what members write', async () => {
    const { session, see } = setup();
    await see(fixture('member/topic-last.html').replace('<!-- THE POST -->', `ახლა არის: ${BERLIN} <br />$&`));
    expect(session.store.get()).toEqual(MEMBER);
  });

  test('decides how dates are read, until the member signs out', async () => {
    const midnightInTbilisi = '30 Dec 2026, 00:00';
    expect(parseSiteDate(midnightInTbilisi)).toBe(Date.UTC(2026, 11, 29, 20));
    await memberSession.observe()(homeShowingTime(BERLIN));
    expect(parseSiteDate('29 Dec 2026, 21:00')).toBe(Date.UTC(2026, 11, 29, 20));
    await memberSession.set(null);
    expect(parseSiteDate(midnightInTbilisi)).toBe(Date.UTC(2026, 11, 29, 20));
  });
});
