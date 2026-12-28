import { formatCompactNumber, formatDateTime, formatRelativeTime } from '@/lib/format';

const NOW = new Date(2026, 5, 15, 14, 0, 0).getTime();
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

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
    expect(formatRelativeTime(NOW - age, NOW)).toBe(expected);
  });

  test('falls back to a date once the calendar day is older than yesterday', () => {
    const shown = formatRelativeTime(new Date(2026, 5, 13, 23).getTime(), NOW);
    expect(shown).toMatch(/13/);
    expect(shown).not.toMatch(/2026/);
  });

  test('adds the year for other years', () => {
    expect(formatRelativeTime(new Date(2019, 2, 4).getTime(), NOW)).toMatch(/2019/);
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
  const shown = formatDateTime(new Date(2026, 5, 15, hour, minute).getTime());
  expect(shown).toMatch(/2026/);
  expect(shown.endsWith(`, ${clock}`)).toBe(true);
  expect(shown).not.toMatch(/am|pm/i);
});
