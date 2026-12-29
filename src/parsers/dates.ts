import type { Timestamp } from '@/models/types';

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

const DATE = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\s+(\d{4})\s*(?:,|-)\s*(\d{1,2}):(\d{2})/i;

export function parseSiteDate(text: string | null | undefined): Timestamp | null {
  const match = DATE.exec(text ?? '');
  if (!match) return null;
  const name = match[2].toLowerCase();
  const month = MONTHS.findIndex((m) => m === name || m.slice(0, 3) === name || (name === 'sept' && m === 'september'));
  const [day, year, hour, minute] = [match[1], match[3], match[4], match[5]].map(Number);
  if (month < 0 || hour > 23 || minute > 59) return null;
  if (new Date(Date.UTC(year, month, day)).getUTCDate() !== day) return null;
  return Date.UTC(year, month, day, hour - FORUM_UTC_OFFSET_HOURS, minute);
}
