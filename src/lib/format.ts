import type { CalendarDate, Timestamp } from '@/models/types';
import { FORUM_UTC_OFFSET_HOURS } from '@/parsers/dates';

import type { Settings } from './settings';
import type { Strings } from './strings';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface DateFormat extends Pick<Settings, 'clock24' | 'relativeTimes' | 'timeZone'> {
  strings: Strings;
  /** Minutes: the zone the forum shows a signed-in member. Guests get the forum's own. */
  forumUtcOffset?: number;
}

type Zone = Pick<DateFormat, 'timeZone' | 'forumUtcOffset'>;

// Shifted so that its UTC fields read as the wall clock of the zone. Use only those.
function toWallClock(timestamp: Timestamp, { timeZone, forumUtcOffset }: Zone): Date {
  const offset =
    timeZone === 'forum'
      ? (forumUtcOffset ?? FORUM_UTC_OFFSET_HOURS * 60)
      : -new Date(timestamp).getTimezoneOffset();
  return new Date(timestamp + offset * MINUTE);
}

function formatDay(wall: Date, strings: Strings, withYear: boolean): string {
  return wall.toLocaleDateString(strings.locale, {
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

const pad = (value: number) => String(value).padStart(2, '0');

// The clock is built by hand: locale formatting follows the device's 12-hour setting.
function formatClock(wall: Date, { strings, clock24 }: DateFormat): string {
  const hours = wall.getUTCHours();
  const minutes = pad(wall.getUTCMinutes());
  if (clock24) return `${pad(hours)}:${minutes}`;
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? strings.time.am : strings.time.pm}`;
}

const KILOBYTE = 1024;

export function formatFileSize(bytes: number, { posting, locale }: Strings): string {
  const kilobytes = bytes / KILOBYTE;
  if (kilobytes < KILOBYTE) return posting.kilobytes(String(Math.ceil(kilobytes)));
  const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  return posting.megabytes((kilobytes / KILOBYTE).toLocaleString(locale, oneDecimal));
}

export function formatShortDate(
  timestamp: Timestamp,
  format: DateFormat,
  now: Timestamp = Date.now(),
): string {
  const wall = toWallClock(timestamp, format);
  const sameYear = wall.getUTCFullYear() === toWallClock(now, format).getUTCFullYear();
  return formatDay(wall, format.strings, !sameYear);
}

export function formatDateTime(timestamp: Timestamp, format: DateFormat): string {
  const wall = toWallClock(timestamp, format);
  return `${formatDay(wall, format.strings, true)}, ${formatClock(wall, format)}`;
}

export function formatCalendarDate(date: CalendarDate, strings: Strings): string {
  return formatDay(new Date(date), strings, true);
}

export function formatRelativeTime(
  timestamp: Timestamp,
  format: DateFormat,
  now: Timestamp = Date.now(),
): string {
  const { time } = format.strings;
  const age = now - timestamp;
  // The site clock can run slightly ahead of the device.
  if (age < -HOUR) return formatShortDate(timestamp, format, now);
  if (age < MINUTE) return time.justNow;
  if (age < HOUR) return time.minutes(Math.floor(age / MINUTE));
  if (age < DAY) return time.hours(Math.floor(age / HOUR));

  const dayNumber = (value: Timestamp) => Math.floor(toWallClock(value, format).getTime() / DAY);
  if (dayNumber(now) - dayNumber(timestamp) === 1) return time.yesterday;
  return formatShortDate(timestamp, format, now);
}

/** For list rows: relative, or a compact exact form when relative times are off. */
export function formatListTime(
  timestamp: Timestamp,
  format: DateFormat,
  now: Timestamp = Date.now(),
): string {
  if (format.relativeTimes) return formatRelativeTime(timestamp, format, now);
  const clock = formatClock(toWallClock(timestamp, format), format);
  return `${formatShortDate(timestamp, format, now)}, ${clock}`;
}

export function formatFullNumber(value: number, strings: Strings): string {
  return value.toLocaleString(strings.locale);
}

// Truncates rather than rounds, so 999 999 stays "999K" and never becomes "1000K".
export function formatCompactNumber(value: number): string {
  if (value < 1000) return String(value);
  const [divisor, suffix] = value < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
  const scaled = value / divisor;
  const shown = scaled < 100 ? Math.floor(scaled * 10) / 10 : Math.floor(scaled);
  return `${shown}${suffix}`;
}
