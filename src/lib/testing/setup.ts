import { settings } from '@/lib/settings';

// The app starts in Georgian; the tests are written against the English texts.
beforeEach(() => settings.set('language', 'en'));
