import AsyncStorage from '@react-native-async-storage/async-storage';

import { fetchPage } from '../client';
import { browserSession, createSession, MAX_USER_AGENT_LENGTH, type SessionStorage } from '../session';

const UA = 'Mozilla/5.0 (Linux; Android 16; wv) Chrome/143.0.0.0';
const URL = 'https://forum.ge/';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const storage: SessionStorage = {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
    removeItem: async (key) => void items.delete(key),
  };
  return { items, storage };
}

afterEach(() => jest.useRealTimers());

describe('session', () => {
  test('survives a restart', async () => {
    const { storage } = memoryStorage();
    await createSession(storage).set(UA);
    const restarted = createSession(storage);
    expect(restarted.userAgent()).toBeNull();
    await restarted.hydrate();
    expect(restarted.userAgent()).toBe(UA);
    expect(restarted.isRecentlyVerified()).toBe(true);
  });

  test('clear forgets it, also after a restart', async () => {
    const { storage, items } = memoryStorage();
    const session = createSession(storage);
    await session.set(UA);
    await session.clear();
    expect(session.userAgent()).toBeNull();
    expect(session.verifiedAt()).toBeNull();
    expect(items.size).toBe(0);
  });

  test('is recently verified for two minutes', async () => {
    jest.useFakeTimers();
    const session = createSession(memoryStorage().storage);
    expect(session.isRecentlyVerified()).toBe(false);
    await session.set(UA);
    jest.setSystemTime(Date.now() + 119_000);
    expect(session.isRecentlyVerified()).toBe(true);
    jest.setSystemTime(Date.now() + 1_000);
    expect(session.isRecentlyVerified()).toBe(false);
  });

  test('a newer User-Agent is not overwritten by a slow load', async () => {
    const { storage } = memoryStorage({
      'browser-session': JSON.stringify({ userAgent: 'old', verifiedAt: 1 }),
    });
    const session = createSession(storage);
    const hydrated = session.hydrate();
    await session.set(UA);
    await hydrated;
    expect(session.userAgent()).toBe(UA);
  });

  test.each(['', '   ', 'line\nbreak', 'ქართული', 'x'.repeat(MAX_USER_AGENT_LENGTH + 1)])(
    'does not store %j, which could not be sent as a header',
    async (value) => {
      const session = createSession(memoryStorage().storage);
      await session.set(value);
      expect(session.userAgent()).toBeNull();
    },
  );

  test.each(['{', 'null', '[]', '{"userAgent":5,"verifiedAt":1}', '{"userAgent":"a\\nb","verifiedAt":1}'])(
    'ignores the damaged stored value %s',
    async (stored) => {
      const session = createSession(memoryStorage({ 'browser-session': stored }).storage);
      await session.hydrate();
      expect(session.userAgent()).toBeNull();
    },
  );

  test('unusable storage does not hold requests back or fail them', async () => {
    const failing = createSession({
      getItem: () => Promise.reject(new Error('disk')),
      setItem: () => Promise.reject(new Error('disk')),
      removeItem: () => Promise.reject(new Error('disk')),
    });
    await failing.hydrate();
    await failing.set(UA);
    expect(failing.userAgent()).toBe(UA);
    await failing.clear();

    jest.useFakeTimers();
    const stuck = createSession({ ...memoryStorage().storage, getItem: () => new Promise(() => {}) });
    const hydrated = stuck.hydrate();
    jest.advanceTimersByTime(2_000);
    await hydrated;
  });
});

describe('fetchPage', () => {
  const realFetch = globalThis.fetch;
  const mockFetch = jest.fn();
  const sentHeaders = () => mockFetch.mock.lastCall?.[1].headers;

  beforeEach(() => {
    mockFetch.mockReset().mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      url,
      headers: new Map(),
      text: async () => 'page',
    }));
    globalThis.fetch = mockFetch as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  // First on purpose: the app's session loads its storage only once.
  test('waits for the stored User-Agent before the first request', async () => {
    let load = (_: string) => {};
    jest
      .mocked(AsyncStorage.getItem)
      .mockReturnValueOnce(new Promise((resolve) => (load = resolve)));
    const page = fetchPage(URL);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mockFetch).not.toHaveBeenCalled();

    load(JSON.stringify({ userAgent: UA, verifiedAt: 1 }));
    await page;
    expect(sentHeaders()).toMatchObject({ 'User-Agent': UA });
  });

  test('sends a User-Agent only while one is stored', async () => {
    await browserSession.clear();
    await fetchPage(URL);
    expect(sentHeaders()).not.toHaveProperty('User-Agent');
    await browserSession.set(UA);
    await fetchPage(URL);
    expect(sentHeaders()).toMatchObject({ 'User-Agent': UA });
  });

  test('a browser check says whether one was just passed', async () => {
    mockFetch.mockImplementation(async (url: string) => ({
      status: 403,
      url,
      headers: new Map([['cf-mitigated', 'challenge']]),
    }));
    await browserSession.clear();
    await expect(fetchPage(URL)).rejects.toMatchObject({ kind: 'blocked', afterVerification: false });
    await browserSession.set(UA);
    await expect(fetchPage(URL)).rejects.toMatchObject({ kind: 'blocked', afterVerification: true });
  });
});
