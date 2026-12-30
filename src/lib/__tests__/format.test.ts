import {
  formatCalendarDate,
  formatCompactNumber,
  formatDateTime,
  formatFileSize,
  formatListTime,
  formatRelativeTime,
  type DateFormat,
} from '@/lib/format';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import { en } from '@/lib/strings';
import { ka } from '@/lib/stringsKa';

const english: DateFormat = { ...DEFAULT_SETTINGS, strings: en };
const georgian: DateFormat = { ...DEFAULT_SETTINGS, strings: ka };
const NOW = new Date(2026, 5, 15, 14, 0, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

test.each([
  [0, '0 KB'],
  [1, '1 KB'],
  [1024000, '1000 KB'],
  [1048576, '1.0 MB'],
  [2.55 * 1048576, '2.6 MB'],
])('a file of %d bytes is "%s"', (bytes, expected) => {
  expect(formatFileSize(bytes, en)).toBe(expected);
});

describe('formatRelativeTime', () => {
  test.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [-5 * MINUTE, 'just now'],
    [5 * MINUTE, '5 min ago'],
    [59 * MINUTE, '59 min ago'],
    [3 * HOUR, '3 h ago'],
    [23 * HOUR, '23 h ago'],
    [25 * HOUR, 'yesterday'],
  ])('%d ms ago is "%s"', (age, expected) => {
    expect(formatRelativeTime(NOW - age, english, NOW)).toBe(expected);
  });

  test('falls back to a date once the calendar day is older than yesterday', () => {
    const shown = formatRelativeTime(new Date(2026, 5, 13, 23).getTime(), english, NOW);
    expect(shown).toMatch(/13/);
    expect(shown).not.toMatch(/2026/);
  });

  test('adds the year for other years', () => {
    expect(formatRelativeTime(new Date(2019, 2, 4).getTime(), english, NOW)).toMatch(/2019/);
  });
});

test.each([
  [0, '0'],
  [999, '999'],
  [1000, '1K'],
  [12_431, '12.4K'],
  [124_900, '124K'],
  [999_999, '999K'],
  [1_250_000, '1.2M'],
])('formatCompactNumber(%d) is %s', (value, expected) => {
  expect(formatCompactNumber(value)).toBe(expected);
});

test.each([
  [14, 7, '14:07'],
  [0, 5, '00:05'],
  [12, 30, '12:30'],
  [23, 59, '23:59'],
])('formatDateTime shows %d:%d on a 24-hour clock', (hour, minute, clock) => {
  const shown = formatDateTime(new Date(2026, 5, 15, hour, minute).getTime(), english);
  expect(shown).toMatch(/2026/);
  expect(shown.endsWith(`, ${clock}`)).toBe(true);
  expect(shown).not.toMatch(/am|pm/i);
});

describe('dates and times follow the language, not the device', () => {
  const date = new Date(2019, 2, 4, 9, 5).getTime();

  test('English', () => {
    expect(formatDateTime(date, english)).toBe('Mar 4, 2019, 09:05');
    expect(formatRelativeTime(new Date(2026, 5, 1).getTime(), english, NOW)).toBe('Jun 1');
  });

  // Node's ICU ends the abbreviated month with a full stop only when a year follows.
  test('Georgian', () => {
    expect(formatDateTime(date, georgian)).toBe('4 მარ. 2019, 09:05');
    expect(formatRelativeTime(new Date(2026, 5, 1).getTime(), georgian, NOW)).toBe('1 ივნ');
    expect(formatRelativeTime(NOW - 5 * MINUTE, georgian, NOW)).toBe('5 წთ წინ');
    expect(formatRelativeTime(NOW - 25 * HOUR, georgian, NOW)).toBe('გუშინ');
  });
});

test.each([
  [0, 5, '12:05 AM'],
  [9, 5, '9:05 AM'],
  [12, 0, '12:00 PM'],
  [12, 59, '12:59 PM'],
  [13, 0, '1:00 PM'],
  [23, 59, '11:59 PM'],
])('%d:%d on a 12-hour clock is %s', (hour, minute, clock) => {
  const date = new Date(2019, 2, 4, hour, minute).getTime();
  expect(formatDateTime(date, { ...english, clock24: false })).toBe(`Mar 4, 2019, ${clock}`);
  expect(formatDateTime(date, { ...georgian, clock24: false })).toBe(`4 მარ. 2019, ${clock}`);
});

describe('formatListTime', () => {
  const recent = NOW - 5 * MINUTE;
  const old = new Date(2022, 1, 4, 11, 27).getTime();

  test('is relative by default', () => {
    expect(formatListTime(recent, english, NOW)).toBe('5 min ago');
    expect(formatListTime(old, english, NOW)).toBe('Feb 4, 2022');
  });

  test('is exact with relative times off, with the year only when it differs', () => {
    const exactEnglish = { ...english, relativeTimes: false };
    const exactGeorgian = { ...georgian, relativeTimes: false };
    expect(formatListTime(recent, exactEnglish, NOW)).toBe('Jun 15, 13:55');
    expect(formatListTime(old, exactEnglish, NOW)).toBe('Feb 4, 2022, 11:27');
    expect(formatListTime(recent, exactGeorgian, NOW)).toBe('15 ივნ, 13:55');
    expect(formatListTime(old, exactGeorgian, NOW)).toBe('4 თებ. 2022, 11:27');
    expect(formatListTime(recent, { ...exactEnglish, clock24: false }, NOW)).toBe(
      'Jun 15, 1:55 PM',
    );
  });
});

describe('time zone', () => {
  const NEW_YORK_WINTER_OFFSET_MINUTES = 300;
  const forum: DateFormat = { ...english, timeZone: 'forum' };
  const exactForum: DateFormat = { ...forum, relativeTimes: false };
  const exactDevice: DateFormat = { ...english, relativeTimes: false };

  // Replaces the zone of the machine running the tests.
  beforeEach(() => {
    jest
      .spyOn(Date.prototype, 'getTimezoneOffset')
      .mockReturnValue(NEW_YORK_WINTER_OFFSET_MINUTES);
  });
  afterEach(() => jest.restoreAllMocks());

  test('the forum zone moves the clock and the calendar date', () => {
    const date = Date.UTC(2026, 0, 10, 21, 30);
    expect(formatDateTime(date, english)).toBe('Jan 10, 2026, 16:30');
    expect(formatDateTime(date, forum)).toBe('Jan 11, 2026, 01:30');
    expect(formatDateTime(date, { ...forum, clock24: false })).toBe('Jan 11, 2026, 1:30 AM');
    expect(formatDateTime(date, { ...forum, strings: ka })).toBe('11 იან. 2026, 01:30');
  });

  test("the forum zone is the member's own when the forum shows them one", () => {
    const date = Date.UTC(2026, 0, 10, 21, 30);
    const inBerlin: DateFormat = { ...forum, forumUtcOffset: 60 };
    const inNewfoundland: DateFormat = { ...forum, forumUtcOffset: -210 };
    expect(formatDateTime(date, inBerlin)).toBe('Jan 10, 2026, 22:30');
    expect(formatDateTime(date, inNewfoundland)).toBe('Jan 10, 2026, 18:00');
    // Ignored for the phone's zone.
    expect(formatDateTime(date, { ...english, forumUtcOffset: 60 })).toBe('Jan 10, 2026, 16:30');
  });

  test('a calendar date never moves', () => {
    const birthday = Date.UTC(1985, 5, 7);
    expect(formatCalendarDate(birthday, en)).toBe('Jun 7, 1985');
    expect(formatCalendarDate(birthday, ka)).toBe('7 ივნ. 1985');
  });

  test('the current year is the one in the chosen zone', () => {
    const date = Date.UTC(2025, 11, 31, 21);
    const now = Date.UTC(2026, 0, 1, 12);
    expect(formatListTime(date, exactForum, now)).toBe('Jan 1, 01:00');
    expect(formatListTime(date, exactDevice, now)).toBe('Dec 31, 2025, 16:00');
  });

  test('yesterday is the one in the chosen zone', () => {
    const now = Date.UTC(2026, 0, 12, 21);
    const midnightInTbilisi = Date.UTC(2026, 0, 11, 20);
    expect(formatRelativeTime(midnightInTbilisi, forum, now)).toBe('yesterday');
    expect(formatRelativeTime(midnightInTbilisi - MINUTE, forum, now)).toBe('Jan 11');
    expect(formatRelativeTime(midnightInTbilisi - MINUTE, english, now)).toBe('yesterday');
  });
});
