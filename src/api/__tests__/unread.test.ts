import { memberSession } from '../memberSession';
import { browserSession } from '../session';
import { fetchFirstUnread } from '../unread';

const TOPIC_ID = 900001014;
const ROW_LINK = `https://forum.ge/?f=29&showtopic=${TOPIC_ID}&view=getnewpost`;
const OWN_ADDRESS = `https://forum.ge/?showtopic=${TOPIC_ID}&view=getnewpost`;
// As the forum was seen to answer.
const TARGET = `https://forum.ge/?showtopic=${TOPIC_ID}&f=&st=270&#entry990000500`;
const FOUND = { kind: 'found', offset: 270, postId: 990000500 };

const realFetch = globalThis.fetch;
const mockFetch = jest.fn();

function answer(html: string, { status = 200, headers = {} as Record<string, string> } = {}) {
  mockFetch.mockImplementation(async (url: string) => ({
    ok: status === 200,
    status,
    url,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    text: async () => html,
  }));
}
const redirectTo = (location: string) => answer('', { status: 302, headers: { location } });
const requested = () => mockFetch.mock.calls.map(([url]) => url);

beforeEach(async () => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
  await browserSession.clear();
  await memberSession.set({ id: 7, name: 'nino' });
  redirectTo(TARGET);
});
afterEach(async () => {
  globalThis.fetch = realFetch;
  await memberSession.set(null);
});

test("asks once at the row's link, and does not go where it leads", async () => {
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual(FOUND);
  expect(requested()).toEqual([ROW_LINK]);
  const [, init] = mockFetch.mock.calls[0];
  expect(init).toMatchObject({ redirect: 'manual' });
  expect(init.method).toBeUndefined();
});

test.each([
  ['no link', null],
  ['a link to another site', `https://example.com/?showtopic=${TOPIC_ID}&view=getnewpost`],
  ['a link without encryption', `http://forum.ge/?showtopic=${TOPIC_ID}&view=getnewpost`],
  ['a link to another topic', 'https://forum.ge/?showtopic=8&view=getnewpost'],
  ['a link to something else', `https://forum.ge/?act=Login&CODE=03&showtopic=${TOPIC_ID}`],
  ['a link that asks for more', `${OWN_ADDRESS}&act=Post`],
])('with %s it asks at the address of the topic', async (_, link) => {
  await expect(fetchFirstUnread(TOPIC_ID, link)).resolves.toEqual(FOUND);
  expect(requested()).toEqual([OWN_ADDRESS]);
});

test('reads the place from a page that refreshes to it', async () => {
  answer(`<meta http-equiv='refresh' content='2; url=${TARGET.replaceAll('&', '&amp;')}' />`);
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual(FOUND);
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test("keeps an offset that is not one of a guest's pages, and does without one of the two", async () => {
  redirectTo(`https://forum.ge/?showtopic=${TOPIC_ID}&st=50&#entry5`);
  await expect(fetchFirstUnread(TOPIC_ID, null)).resolves.toMatchObject({ offset: 50, postId: 5 });
  redirectTo(`https://forum.ge/?showtopic=${TOPIC_ID}&st=30`);
  await expect(fetchFirstUnread(TOPIC_ID, null)).resolves.toMatchObject({ offset: 30, postId: null });
  redirectTo(`https://forum.ge/?showtopic=${TOPIC_ID}&#entry5`);
  await expect(fetchFirstUnread(TOPIC_ID, null)).resolves.toMatchObject({ offset: 0, postId: 5 });
});

test.each([
  ['another topic', 'https://forum.ge/?showtopic=8&st=270&#entry1'],
  ['another site', `https://example.com/?showtopic=${TOPIC_ID}&st=270`],
  ['another page of the forum', 'https://forum.ge/?act=Login&CODE=00'],
  ['no place in the topic', `https://forum.ge/?showtopic=${TOPIC_ID}`],
])('fails when the answer leads to %s', async (_, location) => {
  redirectTo(location);
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({ kind: 'failed' });
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('fails without another try when the page is something else or there is no connection', async () => {
  answer('<html></html>');
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({ kind: 'failed' });
  answer('', { status: 500 });
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({ kind: 'failed' });
  mockFetch.mockRejectedValue(new Error('offline'));
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({ kind: 'failed' });
  expect(mockFetch).toHaveBeenCalledTimes(3);
});

test('a browser check leads to the home page, never to this address', async () => {
  answer('', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({
    kind: 'blocked',
    url: 'https://forum.ge/',
    afterVerification: false,
  });
});

test('asks nothing for a guest', async () => {
  await memberSession.set(null);
  await expect(fetchFirstUnread(TOPIC_ID, ROW_LINK)).resolves.toEqual({ kind: 'failed' });
  expect(mockFetch).not.toHaveBeenCalled();
});
