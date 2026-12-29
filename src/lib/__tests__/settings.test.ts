import { createSettings, DEFAULT_SETTINGS, type SettingsStorage } from '@/lib/settings';

const KEY = 'settings';

function memoryStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const storage: SettingsStorage = {
    getItem: async (key) => items.get(key) ?? null,
    setItem: async (key, value) => void items.set(key, value),
  };
  return { items, storage };
}

const directPlay = (settings: ReturnType<typeof createSettings>) =>
  settings.store.get().facebookDirectPlay;

test('defaults apply before and after loading empty storage', async () => {
  const settings = createSettings(memoryStorage().storage);
  expect(directPlay(settings)).toBe(true);
  await settings.hydrate();
  expect(directPlay(settings)).toBe(true);
});

test('a change survives a restart and is announced once loaded', async () => {
  const { storage } = memoryStorage();
  await createSettings(storage).set('facebookDirectPlay', false);
  const restarted = createSettings(storage);
  const listener = jest.fn();
  restarted.store.subscribe(listener);
  expect(directPlay(restarted)).toBe(true);
  await restarted.hydrate();
  expect(directPlay(restarted)).toBe(false);
  expect(listener).toHaveBeenCalled();
});

test('a change made during the load wins over the stored value', async () => {
  const { storage, items } = memoryStorage({ [KEY]: '{"facebookDirectPlay":true}' });
  const settings = createSettings(storage);
  const hydrated = settings.hydrate();
  const saved = settings.set('facebookDirectPlay', false);
  expect(directPlay(settings)).toBe(false);
  await Promise.all([hydrated, saved]);
  expect(directPlay(settings)).toBe(false);
  expect(JSON.parse(items.get(KEY)!)).toEqual({ ...DEFAULT_SETTINGS, facebookDirectPlay: false });
});

test.each(['{', 'null', '[]', '5', '{}', '{"facebookDirectPlay":"false"}'])(
  'the damaged stored value %s falls back to the default',
  async (stored) => {
    const settings = createSettings(memoryStorage({ [KEY]: stored }).storage);
    await settings.hydrate();
    expect(directPlay(settings)).toBe(true);
  },
);

test('unusable storage still lets a setting change', async () => {
  const settings = createSettings({
    getItem: () => Promise.reject(new Error('disk')),
    setItem: () => Promise.reject(new Error('disk')),
  });
  await settings.hydrate();
  await settings.set('facebookDirectPlay', false);
  expect(directPlay(settings)).toBe(false);
});

describe('language', () => {
  const language = (settings: ReturnType<typeof createSettings>) => settings.store.get().language;

  test('is Georgian by default', async () => {
    const settings = createSettings(memoryStorage().storage);
    expect(language(settings)).toBe('ka');
    await settings.hydrate();
    expect(language(settings)).toBe('ka');
  });

  test('survives a restart, together with the other settings', async () => {
    const { storage } = memoryStorage({ [KEY]: '{"facebookDirectPlay":false}' });
    await createSettings(storage).set('language', 'en');
    const restarted = createSettings(storage);
    await restarted.hydrate();
    expect(restarted.store.get()).toEqual({
      ...DEFAULT_SETTINGS,
      language: 'en',
      facebookDirectPlay: false,
    });
  });

  test.each(['"de"', '"EN"', '5', 'null', '["en"]'])(
    'the unknown stored value %s falls back to the default and leaves the rest alone',
    async (stored) => {
      const raw = `{"language":${stored},"facebookDirectPlay":false}`;
      const settings = createSettings(memoryStorage({ [KEY]: raw }).storage);
      await settings.hydrate();
      expect(settings.store.get()).toEqual({ ...DEFAULT_SETTINGS, facebookDirectPlay: false });
    },
  );
});

describe('theme', () => {
  test('follows the phone by default, and a choice survives a restart', async () => {
    const { storage } = memoryStorage();
    const settings = createSettings(storage);
    await settings.hydrate();
    expect(settings.store.get().theme).toBe('system');
    await settings.set('theme', 'dark');
    const restarted = createSettings(storage);
    await restarted.hydrate();
    expect(restarted.store.get()).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  test.each(['"auto"', '"Dark"', '1', 'null', '["dark"]'])(
    'the bad stored value %s falls back alone',
    async (bad) => {
      const raw = `{"theme":${bad},"facebookDirectPlay":false}`;
      const settings = createSettings(memoryStorage({ [KEY]: raw }).storage);
      await settings.hydrate();
      expect(settings.store.get()).toEqual({ ...DEFAULT_SETTINGS, facebookDirectPlay: false });
    },
  );
});

describe('date and time', () => {
  const CHANGED = { clock24: false, relativeTimes: false, timeZone: 'forum' } as const;

  test('defaults keep the 24-hour clock, relative times and the zone of the phone', async () => {
    const settings = createSettings(memoryStorage().storage);
    await settings.hydrate();
    expect(settings.store.get()).toMatchObject({
      clock24: true,
      relativeTimes: true,
      timeZone: 'device',
    });
  });

  test('changes survive a restart', async () => {
    const { storage } = memoryStorage();
    const settings = createSettings(storage);
    await settings.set('clock24', CHANGED.clock24);
    await settings.set('relativeTimes', CHANGED.relativeTimes);
    await settings.set('timeZone', CHANGED.timeZone);
    const restarted = createSettings(storage);
    await restarted.hydrate();
    expect(restarted.store.get()).toEqual({ ...DEFAULT_SETTINGS, ...CHANGED });
  });

  test.each([
    ['clock24', 'false'],
    ['clock24', 0],
    ['relativeTimes', null],
    ['relativeTimes', 'no'],
    ['timeZone', 'Asia/Tbilisi'],
    ['timeZone', 4],
    ['timeZone', ['forum']],
  ] as const)('a bad stored %s (%j) falls back alone', async (key, bad) => {
    const raw = JSON.stringify({ ...CHANGED, [key]: bad });
    const settings = createSettings(memoryStorage({ [KEY]: raw }).storage);
    await settings.hydrate();
    expect(settings.store.get()).toEqual({
      ...DEFAULT_SETTINGS,
      ...CHANGED,
      [key]: DEFAULT_SETTINGS[key],
    });
  });
});

describe.each(['autoExpandTweets', 'autoExpandTiktok'] as const)('%s', (key) => {
  const autoExpand = (settings: ReturnType<typeof createSettings>) =>
    settings.store.get()[key];

  test('is on by default, and turning it off survives a restart', async () => {
    const { storage } = memoryStorage();
    const settings = createSettings(storage);
    await settings.hydrate();
    expect(autoExpand(settings)).toBe(true);
    await settings.set(key, false);
    const restarted = createSettings(storage);
    await restarted.hydrate();
    expect(restarted.store.get()).toEqual({ ...DEFAULT_SETTINGS, [key]: false });
  });

  test.each(['"false"', '0', 'null'])('the bad stored value %s falls back alone', async (bad) => {
    const raw = `{"${key}":${bad},"facebookDirectPlay":false}`;
    const settings = createSettings(memoryStorage({ [KEY]: raw }).storage);
    await settings.hydrate();
    expect(settings.store.get()).toEqual({ ...DEFAULT_SETTINGS, facebookDirectPlay: false });
  });
});

describe('poll results before voting', () => {
  test('are off by default, and turning them on survives a restart', async () => {
    const { storage } = memoryStorage();
    const settings = createSettings(storage);
    await settings.hydrate();
    expect(settings.store.get().pollResultsBeforeVoting).toBe(false);
    await settings.set('pollResultsBeforeVoting', true);
    const restarted = createSettings(storage);
    await restarted.hydrate();
    expect(restarted.store.get()).toEqual({ ...DEFAULT_SETTINGS, pollResultsBeforeVoting: true });
  });

  test.each(['"true"', '1', 'null'])('the bad stored value %s falls back alone', async (bad) => {
    const raw = `{"pollResultsBeforeVoting":${bad},"facebookDirectPlay":false}`;
    const settings = createSettings(memoryStorage({ [KEY]: raw }).storage);
    await settings.hydrate();
    expect(settings.store.get()).toEqual({ ...DEFAULT_SETTINGS, facebookDirectPlay: false });
  });
});
