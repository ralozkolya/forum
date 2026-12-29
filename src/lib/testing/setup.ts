import { cleanup } from '@testing-library/react-native/pure';

import { settings } from '@/lib/settings';

// The app starts in Georgian; the tests are written against the English texts.
beforeEach(() => settings.set('language', 'en'));

// Testing Library's own cleanup first yields to the event loop with the screen still mounted, and a
// timer that is due by then (a list rendering its next rows) logs an update outside `act`. The
// `pure` entry registers no hooks, so this one runs before that.
afterEach(cleanup);
