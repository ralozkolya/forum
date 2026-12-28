import type { Timestamp } from '@/models/types';

import { strings } from './strings';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatShortDate(timestamp: Timestamp, now: Timestamp = Date.now()): string {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

const pad = (value: number) => String(value).padStart(2, '0');

// The clock is built by hand: locale formatting follows the device's 12-hour setting.
export function formatDateTime(timestamp: Timestamp): string {
  const date = new Date(timestamp);
  const day = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${day}, ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatRelativeTime(timestamp: Timestamp, now: Timestamp = Date.now()): string {
  const age = now - timestamp;
  // The site clock can run slightly ahead of the device.
  if (age < -HOUR) return formatShortDate(timestamp, now);
  if (age < MINUTE) return strings.time.justNow;
  if (age < HOUR) return strings.time.minutes(Math.floor(age / MINUTE));
  if (age < DAY) return strings.time.hours(Math.floor(age / HOUR));

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (new Date(timestamp).toDateString() === yesterday.toDateString()) {
    return strings.time.yesterday;
  }
  return formatShortDate(timestamp, now);
}

// Truncates rather than rounds, so 999 999 stays "999K" and never becomes "1000K".
export function formatCompactNumber(value: number): string {
  if (value < 1000) return String(value);
  const [divisor, suffix] = value < 1_000_000 ? [1000, 'K'] : [1_000_000, 'M'];
  const scaled = value / divisor;
  const shown = scaled < 100 ? Math.floor(scaled * 10) / 10 : Math.floor(scaled);
  return `${shown}${suffix}`;
}
