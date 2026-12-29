import { parseBirthday, parseRegistrationDate, parseSiteDate, siteUtcOffset } from '../dates';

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

test.each([
  ['3-March 19', '2019-03-03'],
  ['1-May 03', '2003-05-01'],
  [' 29-February 24 ', '2024-02-29'],
])('reads the registration date %s', (text, iso) => {
  expect(parseRegistrationDate(text)).toBe(Date.parse(iso));
});

test.each(['', '--', '30-February 16', '5-Foo 16', '0-May 16', '3-March 2019', '3 March 19'])(
  'rejects the registration date "%s"',
  (text) => expect(parseRegistrationDate(text)).toBeNull(),
);

test.each([
  ['7 June 1985', '1985-06-07'],
  ['1 January 2000', '2000-01-01'],
])('reads the birthday %s', (text, iso) => {
  expect(parseBirthday(text)).toBe(Date.parse(iso));
});

test.each(['', '31 April 1990', '7 Foo 1985', '0 May 1990', 'June 1985', '7 June', '7 June 85'])(
  'rejects the birthday "%s"',
  (text) => expect(parseBirthday(text)).toBeNull(),
);

test.each([
  ['29 Dec 2026, 17:09 ', 240],
  ['29 Dec 2026, 16:39', 210],
  ['29 Dec 2026, 01:09', -720],
  ['30 Dec 2026, 02:09', 780],
  // A page out of a cache, or a phone with the wrong date.
  ['1 Jan 2020, 12:00', undefined],
  ['', undefined],
  [undefined, undefined],
])('a page that says it is now %s is %s minutes from UTC', (text, minutes) => {
  expect(siteUtcOffset(text, Date.parse('2026-12-29T13:09:50Z'))).toBe(minutes);
});
