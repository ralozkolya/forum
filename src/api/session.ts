import AsyncStorage from '@react-native-async-storage/async-storage';

export interface SessionStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

interface Verification {
  userAgent: string;
  verifiedAt: number;
}

export const MAX_USER_AGENT_LENGTH = 512;
const STORAGE_KEY = 'browser-session';
const HYDRATION_TIMEOUT_MS = 2_000;
const RECENT_MS = 2 * 60_000;

// OkHttp throws on a header value with other characters, which would fail every request.
export function isValidUserAgent(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_USER_AGENT_LENGTH &&
    /^[\x20-\x7e]*[\x21-\x7e][\x20-\x7e]*$/.test(value)
  );
}

function parseStored(raw: string | null): Verification | null {
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null) return null;
  const { userAgent, verifiedAt } = value as Partial<Record<keyof Verification, unknown>>;
  return isValidUserAgent(userAgent) && typeof verifiedAt === 'number'
    ? { userAgent, verifiedAt }
    : null;
}

export function createSession(storage: SessionStorage) {
  let current: Verification | null = null;
  let changed = false;
  let hydration: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  const load = async () => {
    try {
      const stored = parseStored(await storage.getItem(STORAGE_KEY));
      if (!changed) current = stored;
    } catch {
      // Unreadable storage only costs the user another browser check.
    }
  };

  return {
    hydrate(): Promise<void> {
      hydration ??= new Promise((resolve) => {
        const timer = setTimeout(resolve, HYDRATION_TIMEOUT_MS);
        void load().then(() => {
          clearTimeout(timer);
          resolve();
        });
      });
      return hydration;
    },
    userAgent: () => current?.userAgent ?? null,
    verifiedAt: () => current?.verifiedAt ?? null,
    isRecentlyVerified(): boolean {
      const age = current ? Date.now() - current.verifiedAt : -1;
      return age >= 0 && age < RECENT_MS;
    },
    onVerified(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async set(userAgent: string): Promise<void> {
      if (!isValidUserAgent(userAgent)) return;
      changed = true;
      current = { userAgent, verifiedAt: Date.now() };
      listeners.forEach((listener) => listener());
      await storage.setItem(STORAGE_KEY, JSON.stringify(current)).catch(() => {});
    },
    async clear(): Promise<void> {
      changed = true;
      current = null;
      await storage.removeItem(STORAGE_KEY).catch(() => {});
    },
  };
}

export const browserSession = createSession(AsyncStorage);
