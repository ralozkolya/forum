import { load } from 'cheerio/slim';

export type Dom = ReturnType<typeof load>;
export type Selection = ReturnType<Dom>;

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  middot: '·',
  bull: '•',
};

export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));/gi, (entity, dec, hex, name) => {
    if (name) return NAMED_ENTITIES[name] ?? load(entity, null, false).text();
    const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

/** Where a "please stand by" page leads. */
export function parseRefreshTarget(html: string): string | null {
  const refresh = /<meta http-equiv=(['"])refresh\1 content=(['"])\d+;\s*url=(.*?)\2/i.exec(html);
  return refresh && decodeEntities(refresh[3]);
}

export function cleanText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\b[^>]*>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '');
  return cleanText(decodeEntities(stripped));
}

export function queryId(href: string | undefined, key: string): number | null {
  const match = new RegExp(`[?&;]${key}=(\\d+)(?=[&#]|$)`).exec(href ?? '');
  return match ? Number(match[1]) : null;
}

export function parseCount(text: string): number | null {
  const digits = cleanText(text).replace(/,/g, '');
  return /^\d+$/.test(digits) ? Number(digits) : null;
}
