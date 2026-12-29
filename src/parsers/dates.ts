import type { CalendarDate, Timestamp } from '@/models/types';

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

// Guests always see Tbilisi time, which has no DST.
export const FORUM_UTC_OFFSET_HOURS = 4;

// Members choose a time zone in the forum's settings, and it applies to every time on every page.
let shownUtcOffset = FORUM_UTC_OFFSET_HOURS * 60;

/** Sets the minutes east of UTC of the times on the pages to come. */
export function setShownUtcOffset(minutes = FORUM_UTC_OFFSET_HOURS * 60): void {
  shownUtcOffset = minutes;
}

const MINUTE = 60_000;
const DATE = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\s+(\d{4})\s*(?:,|-)\s*(\d{1,2}):(\d{2})/i;

function calendarDate(year: number, monthName: string, day: number): CalendarDate | null {
  const name = monthName.toLowerCase();
  const month = MONTHS.findIndex((m) => m === name || m.slice(0, 3) === name || (name === 'sept' && m === 'september'));
  if (month < 0) return null;
  const date = Date.UTC(year, month, day);
  return new Date(date).getUTCDate() === day ? date : null;
}

function parseWallClock(text: string | null | undefined): number | null {
  const match = DATE.exec(text ?? '');
  if (!match) return null;
  const [hour, minute] = [match[4], match[5]].map(Number);
  const date = calendarDate(Number(match[3]), match[2], Number(match[1]));
  if (date === null || hour > 23 || minute > 59) return null;
  return date + (hour * 60 + minute) * MINUTE;
}

export function parseSiteDate(text: string | null | undefined): Timestamp | null {
  const wallClock = parseWallClock(text);
  return wallClock === null ? null : wallClock - shownUtcOffset * MINUTE;
}

// The settings offer half hours, from -12 to +12, and an extra hour for daylight saving time.
const OFFSET_STEP = 30;
const MIN_OFFSET = -12 * 60;
const MAX_OFFSET = 13 * 60;

/** The offset that makes the time a page calls the current one true. */
export function siteUtcOffset(text: string | undefined, now: Timestamp): number | undefined {
  const wallClock = parseWallClock(text);
  if (wallClock === null) return undefined;
  const offset = Math.round((wallClock - now) / MINUTE / OFFSET_STEP) * OFFSET_STEP;
  return offset >= MIN_OFFSET && offset <= MAX_OFFSET ? offset : undefined;
}

const REGISTRATION_DATE = /^\s*(\d{1,2})-([a-z]{3,9})\s+(\d{2})\s*$/i;

/** Reads "3-March 19". The forum is younger than 2000, so the year needs no guessing. */
export function parseRegistrationDate(text: string): CalendarDate | null {
  const match = REGISTRATION_DATE.exec(text);
  return match && calendarDate(2000 + Number(match[3]), match[2], Number(match[1]));
}

const BIRTHDAY = /^\s*(\d{1,2})\s+([a-z]{3,9})\s+(\d{4})\s*$/i;

/** Reads "7 June 1985". */
export function parseBirthday(text: string): CalendarDate | null {
  const match = BIRTHDAY.exec(text);
  return match && calendarDate(Number(match[3]), match[2], Number(match[1]));
}
