import { fetchFacebookVideo } from '@/api/facebookVideo';

const URL = 'https://www.facebook.com/reel/1';
const fetchMock = jest.fn();
const originalFetch = globalThis.fetch;

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
});
afterAll(() => {
  globalThis.fetch = originalFetch;
});

const answer = (html: string, status = 200) =>
  fetchMock.mockResolvedValue({ ok: status === 200, status, text: async () => html });

test('asks the plugin page without cookies', async () => {
  answer('<video width="1" height="2">');
  await expect(fetchFacebookVideo(URL)).resolves.toEqual({ aspectRatio: 0.5, posterUrl: null });
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1'),
    expect.objectContaining({ credentials: 'omit' }),
  );
});

test('a page without a video and an error status are failures', async () => {
  answer('<html></html>');
  await expect(fetchFacebookVideo(URL)).rejects.toThrow('No video');
  answer('<video width="1" height="2">', 500);
  await expect(fetchFacebookVideo(URL)).rejects.toThrow('500');
});

test('cancelling and a slow answer abort the request', async () => {
  jest.useFakeTimers();
  fetchMock.mockImplementation(
    (_, { signal }: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
  );
  const caller = new AbortController();
  const cancelled = expect(fetchFacebookVideo(URL, caller.signal)).rejects.toThrow('aborted');
  caller.abort();
  await cancelled;
  const slow = expect(fetchFacebookVideo(URL)).rejects.toThrow('aborted');
  jest.advanceTimersByTime(15_000);
  await slow;
  jest.useRealTimers();
});
