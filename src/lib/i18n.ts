import { settings, useSetting, type Language } from './settings';
import { en, type Strings } from './strings';
import { ka } from './stringsKa';

const DICTIONARIES: Record<Language, Strings> = { ka, en };

// Each language is named in itself, so that its speakers can find it.
export const LANGUAGE_NAMES: Record<Language, string> = { ka: 'ქართული', en: 'English' };

export function useStrings(): Strings {
  return DICTIONARIES[useSetting('language')];
}

/**
 * For event handlers and async code only. The React Compiler caches what a render computes, so
 * text read this way during render would stay in the old language after a change.
 */
export function getStrings(): Strings {
  return DICTIONARIES[settings.store.get().language];
}
