import { fixture as page } from '../../../fixtures/load';
import { sendForm } from '../client';
import { fetchCategory, fetchForum, fetchHome, fetchTopic } from '../index';

const realFetch = globalThis.fetch;
const mockFetch = jest.fn();

beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch as unknown as typeof fetch;
});
afterEach(() => {
  jest.useRealTimers();
  globalThis.fetch = realFetch;
});

function respond(html: string, { status = 200, url, headers }: { status?: number; url?: string; headers?: Record<string, string> } = {}) {
  mockFetch.mockImplementation(async (requested: string) => ({
    ok: status >= 200 && status < 300,
    status,
    url: url ?? requested,
    headers: new Map(Object.entries(headers ?? {})),
    text: async () => html,
  }));
}

test('fetches and parses each page type', async () => {
  respond(page('home/home.html'));
  expect((await fetchHome()).categories).toHaveLength(3);
  respond(page('home/cat36.html'));
  expect((await fetchCategory(36)).forums).toHaveLength(6);
  respond(page('forum/f29-p2.html'));
  expect((await fetchForum(29, { offset: 40 })).pagination).toMatchObject({ offset: 40, currentPage: 2 });
  respond(page('topic/long-last.html'));
  expect((await fetchTopic(900000157, { offset: 1320 })).posts[0].number).toBe(1321);

  expect(mockFetch.mock.calls.map(([url]) => url)).toEqual([
    'https://forum.ge/',
    'https://forum.ge/?act=SC&c=36',
    'https://forum.ge/?showforum=29&sort_key=last_post&sort_by=Z-A&st=40',
    'https://forum.ge/?showtopic=900000157&st=1320',
  ]);
  expect(mockFetch.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
});

test('site error pages carry their kind and url', async () => {
  respond(page('forum/f45.html'));
  await expect(fetchForum(45)).rejects.toMatchObject({
    kind: 'no_permission',
    url: expect.stringContaining('showforum=45'),
  });
  respond(page('topic/invalid.html'));
  await expect(fetchTopic(1)).rejects.toMatchObject({ kind: 'not_found' });
});

test('unrecognisable pages are parse errors', async () => {
  respond('<html><body>maintenance</body></html>');
  for (const request of [fetchHome(), fetchCategory(35), fetchForum(29), fetchTopic(5)]) {
    await expect(request).rejects.toMatchObject({ kind: 'parse', url: expect.stringContaining('forum.ge') });
  }
});

test('http, network and redirect failures', async () => {
  respond('', { status: 522 });
  await expect(fetchHome()).rejects.toMatchObject({ kind: 'http' });

  mockFetch.mockRejectedValue(new TypeError('Network request failed'));
  await expect(fetchHome()).rejects.toMatchObject({ kind: 'network' });

  mockFetch.mockRejectedValue(new Error("fetch failed: Redirect is not allowed when redirect mode is 'error'"));
  await expect(fetchTopic(5)).rejects.toMatchObject({ kind: 'http' });
});

test.each<[string, number, string, Record<string, string>]>([
  ['the header', 403, '', { 'cf-mitigated': 'challenge' }],
  ['the header on an ok response', 200, page('home/home.html'), { 'cf-mitigated': 'challenge' }],
  ['the page title', 403, '<html><title>Just a moment...</title></html>', {}],
  ['the challenge script', 503, '<script src="/cdn-cgi/challenge-platform/h/b/x.js"></script>', {}],
])('a browser check is recognised by %s', async (_, status, html, headers) => {
  respond(html, { status, headers });
  await expect(fetchHome()).rejects.toMatchObject({ kind: 'blocked', url: 'https://forum.ge/' });
  expect(mockFetch).toHaveBeenCalledTimes(1);
});

test('the body marks a browser check only on a 403 or 503', async () => {
  respond('<title>Forbidden</title>', { status: 403 });
  await expect(fetchHome()).rejects.toMatchObject({ kind: 'http' });
  respond('<title>Just a moment...</title>', { status: 500 });
  await expect(fetchHome()).rejects.toMatchObject({ kind: 'http' });
  respond(`${page('home/home.html')}<script src="/cdn-cgi/challenge-platform/x.js"></script>`);
  await expect(fetchHome()).resolves.toBeDefined();
});

test('a followed redirect is not treated as data', async () => {
  const html = page('topic/short.html');
  for (const url of [
    'https://forum.ge/?showtopic=5&view=getlastpost',
    'https://forum.ge/?showtopic=5&st=0&view=getlastpost',
    'https://forum.ge/?showtopic=6&st=0',
    'http://forum.ge/?showtopic=5&st=0',
    'https://example.com/?showtopic=5&st=0',
  ]) {
    respond(html, { url });
    await expect(fetchTopic(5)).rejects.toMatchObject({ kind: 'http' });
  }
  respond(html, { url: 'https://forum.ge/?s=0123456789abcdef0123456789abcdef&showtopic=5&st=0' });
  await expect(fetchTopic(5)).resolves.toBeDefined();
});

test('refuses requests known to be wrong without touching the network', async () => {
  await expect(fetchForum(40)).rejects.toMatchObject({ kind: 'site_message' });
  await expect(fetchTopic(NaN)).rejects.toMatchObject({ kind: 'not_found' });
  await expect(fetchForum(-1)).rejects.toMatchObject({ kind: 'not_found' });
  expect(mockFetch).not.toHaveBeenCalled();
});

function hang() {
  mockFetch.mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        const fail = () => reject(new Error('aborted'));
        if (init.signal?.aborted) fail();
        init.signal?.addEventListener('abort', fail);
      }),
  );
}

test('gives up after 20 seconds', async () => {
  jest.useFakeTimers();
  hang();
  const result = expect(fetchHome()).rejects.toMatchObject({ kind: 'network' });
  jest.advanceTimersByTime(20_000);
  await result;
});

test.each([
  ['a form', 'a=1', 20_000],
  ['a form with a file', new FormData(), 90_000],
])('gives up on sending %s after its own time', async (_, body, timeout) => {
  jest.useFakeTimers();
  hang();
  const settled = jest.fn();
  const sending = sendForm('https://forum.ge/?', body).catch(settled);
  await jest.advanceTimersByTimeAsync(timeout - 1);
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(settled).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await sending;
  expect(settled).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network' }));
});

test("a caller's abort cancels the request and is not reported as a forum error", async () => {
  hang();
  const controller = new AbortController();
  const result = expect(fetchHome(controller.signal)).rejects.not.toHaveProperty('kind');
  controller.abort();
  await result;
});
