import AsyncStorage from '@react-native-async-storage/async-storage';

import { createStore, useStore } from './store';

export const LANGUAGES = ['ka', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const TIME_ZONES = ['device', 'forum'] as const;
export type TimeZone = (typeof TIME_ZONES)[number];

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export interface Settings {
  language: Language;
  theme: Theme;
  facebookDirectPlay: boolean;
  autoExpandTweets: boolean;
  autoExpandTiktok: boolean;
  clock24: boolean;
  relativeTimes: boolean;
  timeZone: TimeZone;
  pollResultsBeforeVoting: boolean;
}

export type SettingsStorage = Pick<typeof AsyncStorage, 'getItem' | 'setItem'>;

export const DEFAULT_SETTINGS: Settings = {
  language: 'ka',
  theme: 'system',
  facebookDirectPlay: true,
  autoExpandTweets: true,
  autoExpandTiktok: true,
  clock24: true,
  relativeTimes: true,
  timeZone: 'device',
  pollResultsBeforeVoting: false,
};
const STORAGE_KEY = 'settings';

const isLanguage = (value: unknown): value is Language =>
  (LANGUAGES as readonly unknown[]).includes(value);

const isTimeZone = (value: unknown): value is TimeZone =>
  (TIME_ZONES as readonly unknown[]).includes(value);

const isTheme = (value: unknown): value is Theme =>
  (THEMES as readonly unknown[]).includes(value);

function parseStored(raw: string | null): Partial<Settings> {
  if (!raw) return {};
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null) return {};
  const {
    language,
    theme,
    facebookDirectPlay,
    autoExpandTweets,
    autoExpandTiktok,
    clock24,
    relativeTimes,
    timeZone,
    pollResultsBeforeVoting,
  } = value as Partial<Record<keyof Settings, unknown>>;
  return {
    ...(isLanguage(language) && { language }),
    ...(isTheme(theme) && { theme }),
    ...(typeof facebookDirectPlay === 'boolean' && { facebookDirectPlay }),
    ...(typeof autoExpandTweets === 'boolean' && { autoExpandTweets }),
    ...(typeof autoExpandTiktok === 'boolean' && { autoExpandTiktok }),
    ...(typeof clock24 === 'boolean' && { clock24 }),
    ...(typeof relativeTimes === 'boolean' && { relativeTimes }),
    ...(isTimeZone(timeZone) && { timeZone }),
    ...(typeof pollResultsBeforeVoting === 'boolean' && { pollResultsBeforeVoting }),
  };
}

export function createSettings(storage: SettingsStorage) {
  const store = createStore(DEFAULT_SETTINGS);
  let changes: Partial<Settings> = {};
  let hydration: Promise<void> | null = null;

  const load = async () => {
    try {
      const stored = parseStored(await storage.getItem(STORAGE_KEY));
      store.set({ ...DEFAULT_SETTINGS, ...stored, ...changes });
    } catch {
      // Unreadable storage leaves the defaults in place.
    }
  };

  const hydrate = () => (hydration ??= load());

  return {
    store,
    hydrate,
    async set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
      changes = { ...changes, [key]: value };
      store.set({ ...store.get(), [key]: value });
      // Writing before the load would replace the other stored settings with defaults.
      await hydrate();
      await storage.setItem(STORAGE_KEY, JSON.stringify(store.get())).catch(() => {});
    },
  };
}

export const settings = createSettings(AsyncStorage);

export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  return useStore(settings.store)[key];
}
