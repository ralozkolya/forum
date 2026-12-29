import AsyncStorage from '@react-native-async-storage/async-storage';

import { createStore } from '@/lib/store';
import type { Member } from '@/models/types';
import { setShownUtcOffset } from '@/parsers/dates';
import { parseNewMessageCount, parseSessionMarker } from '@/parsers/member';

import type { SessionStorage } from './session';

const STORAGE_KEY = 'member-session';

function parseStored(raw: string | null): Member | null {
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null) return null;
  const { id, name, utcOffset } = value as Partial<Record<keyof Member, unknown>>;
  if (typeof name !== 'string' || !name) return null;
  if (id !== null && !Number.isSafeInteger(id)) return null;
  return {
    id: id as number | null,
    name,
    ...(Number.isSafeInteger(utcOffset) ? { utcOffset: utcOffset as number } : {}),
  };
}

const isSame = (a: Member | null, b: Member | null) =>
  a?.id === b?.id && a?.name === b?.name && a?.utcOffset === b?.utcOffset;

// Only the home page tells the time zone.
function merge(seen: Member | null, current: Member | null): Member | null {
  if (!seen) return current;
  return seen.utcOffset === undefined && seen.id === current?.id
    ? { ...seen, utcOffset: current?.utcOffset }
    : seen;
}

/** Who the forum's cookies belong to, as far as its pages have told. Never holds a credential. */
export function createMemberSession(storage: SessionStorage) {
  const store = createStore<Member | null>(null);
  // By the forum's own count. Never stored.
  const newMessages = createStore(0);
  const endListeners = new Set<() => void>();
  let changed = false;
  let hydration: Promise<void> | null = null;
  let transitions = 0;
  let epoch = 0;

  const load = async () => {
    try {
      const stored = parseStored(await storage.getItem(STORAGE_KEY));
      if (!changed) store.set(stored);
    } catch {
      // Without it the drawer only waits for the first page.
    }
  };

  const hydrate = () => (hydration ??= load());

  const set = async (member: Member | null): Promise<void> => {
    changed = true;
    if (member?.id !== store.get()?.id) newMessages.set(0);
    store.set(member);
    const saved = member
      ? storage.setItem(
          STORAGE_KEY,
          JSON.stringify({ id: member.id, name: member.name, utcOffset: member.utcOffset }),
        )
      : storage.removeItem(STORAGE_KEY);
    await saved.catch(() => {});
  };

  return {
    store,
    newMessages,
    hydrate,
    set,
    /** Call before requesting a page, and the returned function with the page. */
    observe(): (html: string) => Promise<void> {
      const hydrated = hydrate();
      const startedIn = epoch;
      return (html) => {
        const marker = parseSessionMarker(html);
        if (!marker) return hydrated;
        return hydrated.then(() => {
          // A page requested before or during a sign-in or sign-out may show the other session.
          if (transitions > 0 || startedIn !== epoch) return;
          const current = store.get();
          const next = marker.kind === 'member' ? merge(marker.member, current) : null;
          if (!isSame(next, current)) void set(next);
          if (next) {
            const count = parseNewMessageCount(html);
            if (count !== null) newMessages.set(count);
          } else if (current) {
            endListeners.forEach((listener) => listener());
          }
        });
      };
    },
    /** Runs a sign-in or sign-out, during which observed pages are ignored. */
    async transition<T>(action: () => Promise<T>): Promise<T> {
      transitions++;
      try {
        return await action();
      } finally {
        transitions--;
        epoch++;
      }
    },
    /** Notifies when a member turns out to be a guest without having signed out. */
    onEnded(listener: () => void): () => void {
      endListeners.add(listener);
      return () => void endListeners.delete(listener);
    },
  };
}

export const memberSession = createMemberSession(AsyncStorage);

memberSession.store.subscribe(() => setShownUtcOffset(memberSession.store.get()?.utcOffset));
