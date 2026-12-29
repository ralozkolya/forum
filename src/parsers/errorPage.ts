import { load } from 'cheerio/slim';

import { ForumError, type ForumErrorKind } from '@/models/types';

import { cleanText } from './html';

const ERROR_TITLE = /<title>\s*ფორუმის შეტყობინება\s*<\/title>/;

function kindOf(message: string): ForumErrorKind {
  // The second one is the answer to an unknown member id.
  if (/out of date or broken|incorrect use of one of the board files/i.test(message)) return 'not_found';
  if (/არ გაქვთ ამ ფუნქციის გამოყენების უფლება/.test(message)) return 'no_permission';
  return 'site_message';
}

export function detectErrorPage(html: string, url: string | null = null): ForumError | null {
  if (!ERROR_TITLE.test(html)) return null;
  const message = cleanText(load(html)('.tablefill span.postcolor').first().text());
  return new ForumError(kindOf(message), message || 'The forum returned an error page', url);
}

export function unrecognisedPage(html: string, what: string): ForumError {
  return detectErrorPage(html) ?? new ForumError('parse', `Could not recognise the ${what} page`);
}
