import { CHALLENGED, installPictureSite, PICTURE_URI } from '@/lib/testing/pictureSite';

import {
  cachedPicture,
  FAILURE_LASTS_MS,
  forgetPictureFailure,
  isForumPicture,
  MAX_CACHE_LENGTH,
  MAX_PICTURE_BYTES,
  recoverPicture,
  rejectPicture,
  retryPictures,
} from '../picture';
import { browserSession } from '../session';

const UA = 'Mozilla/5.0 (Linux; Android 16; wv) Chrome/143.0.0.0';

let site: ReturnType<typeof installPictureSite>;
let count = 0;
// What is known about an address outlives a test, so each one takes new addresses.
const newAddress = () => `https://forum.ge/avatars/av-${++count}.jpg`;

beforeEach(() => {
  site = installPictureSite();
});
afterEach(() => jest.restoreAllMocks());

test.each([
  'https://forum.ge/html/emoticons/lol.gif',
  'https://forum.ge/avatars/av-9000065.jpg',
  'https://forum.ge/uploads/a%20b.PNG',
  'https://img.forum.ge/photo.jpg',
  'https://img.forum.ge/attach/photo.png',
])('%s is a picture of the forum', (address) => expect(isForumPicture(address)).toBe(true));

const REFUSED = [
  'http://forum.ge/html/emoticons/lol.gif',
  '//forum.ge/html/emoticons/lol.gif',
  'https://forum.ge.example.com/lol.gif',
  'https://evilforum.ge/lol.gif',
  'http://img.forum.ge/lol.gif',
  'https://www.forum.ge/lol.gif',
  'https://ximg.forum.ge/lol.gif',
  'https://img.forum.ge.example.com/lol.gif',
  'https://img.forum.ge:8443/lol.gif',
  'https://user@img.forum.ge/lol.gif',
  'https://img.forum.ge/?x=.gif',
  'https://img.forum.ge/index.php',
  'https://forum.ge@example.com/lol.gif',
  'https://forum.ge:pass@example.com/lol.gif',
  'https://user@forum.ge/lol.gif',
  'https://forum.ge:8443/lol.gif',
  'https://forum.ge\\@example.com/lol.gif',
  'https://forum.ge/\\example.com/lol.gif',
  'https://example.com/https://forum.ge/lol.gif',
  'https://example.com/?forum.ge/lol.gif',
  ' https://forum.ge/lol.gif',
  'https://forum.ge/lol.gif\nhttps://example.com/',
  'https://forum.ge/',
  'https://forum.ge/index.php',
  'https://forum.ge/?act=Login&CODE=03',
  'https://forum.ge/?act=Login&x=.gif',
  'https://forum.ge/lol.gif/../index.php',
  'https://forum.ge/lol.gif/%2e%2e/index.php',
  'https://forum.ge/index.php#.gif',
  'data:image/gif;base64,R0lG',
  '',
];

test.each(REFUSED)('%j gets no request, let alone the identity', async (address) => {
  await browserSession.set(UA);
  expect(isForumPicture(address)).toBe(false);
  expect(await recoverPicture(address)).toBeNull();
  expect(site.requests).toEqual([]);
});

test('asks for the picture the way pages are asked for', async () => {
  await browserSession.set(UA);
  const address = newAddress();
  expect(await recoverPicture(address)).toBe(PICTURE_URI);
  expect(site.requests).toHaveLength(1);
  const { url, init } = site.requests[0];
  expect(url).toBe(address);
  expect(init.headers).toMatchObject({ 'User-Agent': UA, 'Accept-Language': 'ka,en;q=0.8' });
  expect(init.redirect).toBe('error');
  // Left out, as for pages, they default to GET and to sending the cookies.
  expect(init).not.toHaveProperty('method');
  expect(init).not.toHaveProperty('body');
  expect(init).not.toHaveProperty('credentials');
});

test('sends no User-Agent of its own before a check was passed', async () => {
  await browserSession.clear();
  await recoverPicture(newAddress());
  expect(site.requests[0].init.headers).not.toHaveProperty('User-Agent');
});

test('requests made together share one download, and later ones its result', async () => {
  const address = newAddress();
  const both = await Promise.all([recoverPicture(address), recoverPicture(address)]);
  expect(both).toEqual([PICTURE_URI, PICTURE_URI]);
  expect(cachedPicture(address)).toBe(PICTURE_URI);
  expect(await recoverPicture(address)).toBe(PICTURE_URI);
  expect(site.requests).toHaveLength(1);
});

test.each([
  ['a browser check', CHALLENGED],
  ['a page', { type: 'text/html' }],
  ['a picture announced as too large', { length: MAX_PICTURE_BYTES + 1 }],
  ['a picture that turns out too large', { length: null, size: MAX_PICTURE_BYTES + 1 }],
  ['an empty picture', { size: 0 }],
  ['no connection', new Error('Network request failed')],
])('%s is a failure', async (_, answer) => {
  site.answer = answer;
  const address = newAddress();
  expect(await recoverPicture(address)).toBeNull();
  expect(cachedPicture(address)).toBeNull();
});

test('takes a picture of exactly the largest size', async () => {
  site.answer = { size: MAX_PICTURE_BYTES };
  expect(await recoverPicture(newAddress())).toBe(PICTURE_URI);
});

test('a failure is remembered for a while', async () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  site.answer = CHALLENGED;
  const address = newAddress();
  await recoverPicture(address);
  now.mockReturnValue(1_000_000 + FAILURE_LASTS_MS - 1);
  await recoverPicture(address);
  expect(site.requests).toHaveLength(1);
  now.mockReturnValue(1_000_000 + FAILURE_LASTS_MS);
  await recoverPicture(address);
  expect(site.requests).toHaveLength(2);
});

test.each([
  ['its screen is shown again', (address: string) => forgetPictureFailure(address)],
  ['a refresh', () => retryPictures()],
  ['a passed browser check', () => browserSession.set(UA)],
])('a failure is forgotten after %s', async (_, happen) => {
  const address = newAddress();
  site.answer = CHALLENGED;
  await recoverPicture(address);
  await happen(address);
  site.answer = {};
  expect(await recoverPicture(address)).toBe(PICTURE_URI);
});

test('a download from before the check does not count against the one after it', async () => {
  const address = newAddress();
  site.answer = CHALLENGED;
  const release = site.hold();
  const before = recoverPicture(address);
  await browserSession.set(UA);
  site.answer = {};
  const after = recoverPicture(address);
  release();
  expect(await before).toBeNull();
  expect(await after).toBe(PICTURE_URI);
  expect(cachedPicture(address)).toBe(PICTURE_URI);
  expect(site.requests).toHaveLength(2);
});

test('a picture that cannot be drawn is neither kept nor fetched again', async () => {
  const address = newAddress();
  await recoverPicture(address);
  rejectPicture(address);
  expect(cachedPicture(address)).toBeNull();
  expect(await recoverPicture(address)).toBeNull();
  expect(site.requests).toHaveLength(1);
});

test('the oldest pictures make room for new ones', async () => {
  site.answer = { uri: 'x'.repeat(MAX_CACHE_LENGTH / 2) };
  const [first, second, third] = [newAddress(), newAddress(), newAddress()];
  await recoverPicture(first);
  await recoverPicture(second);
  expect(cachedPicture(first)).not.toBeNull();
  await recoverPicture(third);
  expect(cachedPicture(first)).toBeNull();
  expect(cachedPicture(second)).not.toBeNull();
  expect(cachedPicture(third)).not.toBeNull();
});
