import { useEffect, useState } from 'react';

import { settings } from '@/lib/settings';

// Storage that never answers must not keep the app hidden.
export const SETTINGS_TIMEOUT_MS = 1_000;

/** Loads the stored settings, and is true once they apply or have taken too long. */
export function useSettingsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const finish = () => setReady(true);
    const timer = setTimeout(finish, SETTINGS_TIMEOUT_MS);
    void settings.hydrate().then(finish);
    return () => clearTimeout(timer);
  }, []);
  return ready;
}
