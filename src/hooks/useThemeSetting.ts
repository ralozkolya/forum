import { useEffect } from 'react';
import { Appearance } from 'react-native';

import { settings } from '@/lib/settings';

function applyTheme() {
  const { theme } = settings.store.get();
  Appearance.setColorScheme(theme === 'system' ? 'auto' : theme);
}

/** Makes the colour scheme of the whole app, native parts included, follow the theme setting. */
export function useThemeSetting() {
  // Not from a render: the stored theme must apply before the render that uncovers the app.
  useEffect(() => {
    applyTheme();
    return settings.store.subscribe(applyTheme);
  }, []);
}
