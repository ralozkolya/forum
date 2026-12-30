import { load } from 'cheerio/slim';

import type { BlockNode, Profile, ProfileActivity } from '@/models/types';

import { parseBody } from './body';
import { parseBirthday, parseRegistrationDate, parseSiteDate } from './dates';
import { unrecognisedPage } from './errorPage';
import { cleanText, htmlToText, parseCount, queryId, type Selection } from './html';
import { parseAvatarUrl, parseMessageLink } from './shared';
import { absoluteUrl } from './url';

const LABELS = {
  postCount: 'ჯამური პოსტების რაოდენობა',
  postsPerDay: 'შეტყობინება დღეში',
  joined: 'დარეგისტრირებულია',
  mostActiveIn: 'ყველაზე აქტიური',
  status: 'სტატუსი',
  lastPost: 'Last Post',
  skype: 'Skype',
  icq: 'ICQ Number',
  yahoo: 'Yahoo Identity',
  msn: 'MSN Identity',
  website: 'საწყისი გვერდი',
  birthday: 'დაბადების თარიღი',
  location: 'ადგილმდებარეობა',
  interests: 'ინტერესები',
  gender: 'სქესი',
  group: 'ჯგუფი',
  title: 'მომხმარებლის სტატუსი',
  avatar: 'ავატარი',
  message: 'პირადი მიმოწერა',
};

const NO_INFORMATION = 'ინფორმაცია არ არის';

// Raw, because a signature is member markup that can hold tables of its own. Members see their own
// warning level below it.
const SIGNATURE =
  /<b>ხელმოწერა<\/b><\/td>\s*<td\b[^>]*>([\s\S]*?)<\/td>\s*<\/tr>\s*(?:<!--\{WARN_LEVEL\}-->|<tr>\s*<td class="row3"[^>]*><b>გაფრთხილებების დონე<\/b>|<\/table>\s*<\/div>)/;

function parseSignature(html: string): BlockNode[] | null {
  const blocks = parseBody(SIGNATURE.exec(html)?.[1] ?? '');
  return blocks.length > 0 ? blocks : null;
}

function parseMostActive(cell: Selection | undefined): ProfileActivity['mostActiveIn'] {
  const link = cell?.find('a').first();
  const id = queryId(link?.attr('href'), 'f');
  const name = cleanText(link?.text() ?? '');
  // A member without posts gets forum 0 with no name.
  if (!cell || !id || !name) return null;
  const count = /<br\s*\/?>\s*(\d+)\s/i.exec(cell.html() ?? '');
  return { forum: { id, name }, postCount: count ? Number(count[1]) : null };
}

function parseOnline(cell: Selection | undefined): boolean | null {
  const status = /\b(online|offline)\b/i.exec(cell?.find('img').first().attr('alt') ?? '');
  return status && status[1].toLowerCase() === 'online';
}

function parseWebsite(cell: Selection | undefined): string | null {
  const href = cell?.find('a').first().attr('href')?.trim();
  return href && /^https?:\/\/[^/\s]/i.test(href) ? absoluteUrl(href) : null;
}

export function parseProfile(html: string): Profile {
  const $ = load(html);
  const name = cleanText($('#profilename').first().text());
  const rows = new Map<string, Selection>();
  $('td.row3').each((_, element) => {
    const label = cleanText($(element).text()).replace(/:$/, '');
    if (!rows.has(label)) rows.set(label, $(element).next('td.row1'));
  });
  if (!name || !rows.has(LABELS.postCount)) throw unrecognisedPage(html, 'profile');

  const cell = (key: keyof typeof LABELS) => rows.get(LABELS[key]);
  const text = (key: keyof typeof LABELS) => {
    const value = htmlToText(cell(key)?.html() ?? '');
    return value && value !== NO_INFORMATION ? value : null;
  };
  const postsPerDay = text('postsPerDay');
  return {
    name,
    title: text('title'),
    group: text('group'),
    avatarUrl: parseAvatarUrl(cell('avatar')?.find('img').first().attr('src')),
    activity: {
      postCount: parseCount(cell('postCount')?.find('b').first().text() ?? ''),
      postsPerDay: postsPerDay && /^\d+(?:\.\d+)?$/.test(postsPerDay) ? Number(postsPerDay) : null,
      joined: parseRegistrationDate(text('joined') ?? ''),
      lastPostAt: parseSiteDate(text('lastPost')),
      mostActiveIn: parseMostActive(cell('mostActiveIn')),
      online: parseOnline(cell('status')),
      warnLevel: parseCount(
        $('td.row1 > a[href^="javascript:"][href*="act=warn&"]').first().text(),
      ),
    },
    information: {
      website: parseWebsite(cell('website')),
      birthday: parseBirthday(text('birthday') ?? ''),
      location: text('location'),
      interests: text('interests'),
      gender: text('gender'),
    },
    contact: {
      skype: text('skype'),
      icq: text('icq'),
      yahoo: text('yahoo'),
      msn: text('msn'),
    },
    signature: parseSignature(html),
    messageUrl: parseMessageLink(cell('message')?.html() ?? ''),
    contactUrl:
      $('#profilename + div a[href*="act=Msg&CODE=02&MID="]').first().attr('href') ?? null,
    postsSearchUrl:
      $('#profilename + div a[href*="CODE=getalluser&"]').first().attr('href') ?? null,
  };
}
