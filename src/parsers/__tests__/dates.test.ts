import { parseSiteDate } from '../dates';

test.each([
  ['28 Dec 2026, 23:24', '2026-12-28T19:24:00Z'],
  ['5 May 2016, 12:49', '2016-05-05T08:49:00Z'],
  ['This topic was started: 11 February 2026, 13:38 ', '2026-02-11T09:38:00Z'],
  ['28th December 2026 - 23:09', '2026-12-28T19:09:00Z'],
  ['1st January 2027 - 02:30', '2026-12-31T22:30:00Z'],
  ['3rd June 2003 - 04:00', '2003-06-03T00:00:00Z'],
])('reads %s as Tbilisi time', (text, iso) => {
  expect(parseSiteDate(text)).toBe(Date.parse(iso));
});

test.each(['', '--', 'yesterday', '30-January 16', '31 Feb 2026, 10:00', '5 Foo 2026, 10:00', '5 May 2026, 25:00', null, undefined])(
  'returns null for %s',
  (text) => {
    expect(parseSiteDate(text)).toBeNull();
  },
);
