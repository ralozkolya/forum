import { MEMBER } from '@/lib/testing/forumAccount';
import {
  formPage,
  formPageWithoutNullVote,
  guestPage,
  installPollSite,
  NULL_VOTE_BODY,
  TOPIC_ID,
  topicPage,
  VOTE_URL,
} from '@/lib/testing/pollSite';
import type { Poll } from '@/models/types';
import { parseTopic } from '@/parsers/topic';

import { memberSession } from '../memberSession';
import { fetchPollResults, sendVote, type Vote } from '../poll';
import { browserSession } from '../session';

const realFetch = globalThis.fetch;
const FAILED = { kind: 'failed' };
let site: ReturnType<typeof installPollSite>;
let poll: Poll;

const vote = (overrides: Partial<Vote> = {}) =>
  sendVote({ topicId: TOPIC_ID, offset: 0, poll, ballot: 5, ...overrides });
const withForm = (form: Partial<NonNullable<Poll['voteForm']>>): Poll => ({
  ...poll,
  voteForm: { ...poll.voteForm!, ...form },
});
const sent = () => site.requests.map(({ method, url }) => [method, url]);

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installPollSite();
  poll = parseTopic(formPage(), 0).poll!;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the request', () => {
  test('is what the Vote button sends, and the page viewed tells that it counted', async () => {
    const result = await vote({ offset: 15 });
    expect(result).toMatchObject({ kind: 'recorded', poll: { voteForm: null } });
    expect(sent()).toEqual([
      ['POST', VOTE_URL],
      ['GET', topicPage(15)],
    ]);
    expect(site.votes()[0].body).toBe('poll_vote=5&submit=Vote!');
  });

  test('of a null vote has its button and no choice', async () => {
    await expect(vote({ ballot: 'nullVote' })).resolves.toMatchObject({ kind: 'recorded' });
    expect(site.votes()).toMatchObject([{ url: VOTE_URL, body: NULL_VOTE_BODY }]);
  });

  test('carries the hidden fields of the form', async () => {
    const voted = withForm({ hidden: [['key', 'a b']] });
    await vote({ poll: voted });
    await vote({ poll: voted, ballot: 'nullVote' });
    expect(site.votes().map(({ body }) => body)).toEqual([
      'key=a+b&poll_vote=5&submit=Vote!',
      `key=a+b&${NULL_VOTE_BODY}`,
    ]);
  });

  test.each([-1, 13, 1.5, NaN])('is not sent for the choice %s', async (ballot) => {
    await expect(vote({ ballot })).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test('of a null vote is not made up for a form without its button', async () => {
    poll = parseTopic(formPageWithoutNullVote(), 0).poll!;
    await expect(vote({ ballot: 'nullVote' })).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test.each([
    'https://example.com/?act=Poll&t=1',
    'http://forum.ge/?act=Poll&t=1',
    '//example.com/?act=Poll',
  ])('is not sent to %s', async (action) => {
    await expect(vote({ poll: withForm({ action }) })).resolves.toEqual(FAILED);
    await expect(vote({ poll: withForm({ action }), ballot: 'nullVote' })).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test('is refused while another one in the topic is under way', async () => {
    const results = await Promise.all([vote(), vote(), vote({ ballot: 'nullVote' })]);
    expect(results.map(({ kind }) => kind)).toEqual(['recorded', 'failed', 'failed']);
    expect(site.votes().map(({ body }) => body)).toEqual(['poll_vote=5&submit=Vote!']);
  });
});

describe('the outcome', () => {
  test('a page that still has the form means failure', async () => {
    site.countsVotes = false;
    await expect(vote()).resolves.toEqual(FAILED);
    await expect(vote({ ballot: 'nullVote' })).resolves.toEqual(FAILED);
  });

  test('results shown to a guest after a lost session are not a counted vote', async () => {
    site.signedIn = false;
    await expect(vote()).resolves.toEqual(FAILED);
  });

  test('a redirect or a lost connection leaves it to the page', async () => {
    site.voteError = new Error('Network request failed');
    await expect(vote()).resolves.toMatchObject({ kind: 'recorded' });
    site.voted = false;
    site.countsVotes = false;
    await expect(vote()).resolves.toEqual(FAILED);
  });

  test('without the page it is a failure', async () => {
    const working = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return working(url, init);
      throw new Error('Network request failed');
    }) as typeof fetch;
    await expect(vote()).resolves.toEqual(FAILED);
  });

  test('a browser check on the vote leads to the topic page', async () => {
    site.challenge = ({ method }) => method === 'POST';
    await expect(vote()).resolves.toEqual({
      kind: 'blocked',
      url: `https://forum.ge/?showtopic=${TOPIC_ID}`,
      afterVerification: false,
    });
    expect(sent()).toEqual([['POST', VOTE_URL]]);
  });

  test('a resumed vote is sent only if the page still has the form', async () => {
    site.voted = true;
    await expect(vote({ resumed: true })).resolves.toMatchObject({ kind: 'recorded' });
    expect(site.votes()).toHaveLength(0);
    site.voted = false;
    await expect(vote({ resumed: true })).resolves.toMatchObject({ kind: 'recorded' });
    expect(site.votes()).toHaveLength(1);
  });
});

describe('results before voting', () => {
  test('come from the page guests see, and leave the session alone', async () => {
    const results = await fetchPollResults(TOPIC_ID, poll);
    expect(results.options[5]).toMatchObject({ text: poll.options[5].text, votes: 5, percent: 5 });
    expect(site.requests).toEqual([
      { method: 'GET', url: topicPage(), body: null, credentials: 'omit' },
    ]);
    expect(memberSession.store.get()).toEqual(MEMBER);
  });

  test.each([
    ['a server error', { status: 500, html: '' }],
    ['a browser check', { status: 403, headers: { 'cf-mitigated': 'challenge' }, html: '' }],
    ['a page without results', { html: formPage() }],
    ['other choices', { html: guestPage().replace('rafthrks', 'other') }],
  ])('fail on %s', async (_, answer) => {
    site.guest = answer;
    await expect(fetchPollResults(TOPIC_ID, poll)).rejects.toThrow();
    expect(site.requests).toHaveLength(1);
  });
});
