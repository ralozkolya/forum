/** In UTF-16 units, as text inputs report it. */
export interface TextSelection {
  start: number;
  end: number;
}

export interface TextEdit {
  text: string;
  selection: TextSelection;
}

export type SimpleTag = 'B' | 'I' | 'U' | 'QUOTE' | 'CODE' | 'SPOILER' | 'OFFTOPIC';

/** As the forum's buttons write them. */
export type EmbedTag = 'FBV2' | 'twitter' | 'tiktok';

const LIST_START = '[LIST]\n';
const LIST_ITEM = '[*]';
const LIST_END = '\n[/LIST]\n';

function within(text: string, { start, end }: TextSelection): TextSelection {
  const clamp = (index: number) => Math.min(Math.max(index, 0), text.length);
  return { start: clamp(Math.min(start, end)), end: clamp(Math.max(start, end)) };
}

/** Puts the tags around the selection, which stays selected, or around the cursor. */
function surround(text: string, selection: TextSelection, open: string, close: string): TextEdit {
  const { start, end } = within(text, selection);
  return {
    text: text.slice(0, start) + open + text.slice(start, end) + close + text.slice(end),
    selection: { start: start + open.length, end: end + open.length },
  };
}

/** Never replaces the selection: what the member wrote is not lost to a tap on a button. */
function insertAfter(text: string, selection: TextSelection, inserted: string): TextEdit {
  const { end } = within(text, selection);
  const cursor = end + inserted.length;
  return {
    text: text.slice(0, end) + inserted + text.slice(end),
    selection: { start: cursor, end: cursor },
  };
}

export const addTag = (text: string, selection: TextSelection, tag: SimpleTag): TextEdit =>
  surround(text, selection, `[${tag}]`, `[/${tag}]`);

/** Without a selection the address becomes the link's text, selected so that typing replaces it. */
export function addLink(text: string, selection: TextSelection, address: string): TextEdit {
  const { start, end } = within(text, selection);
  const open = `[URL=${address}]`;
  if (start < end) return surround(text, selection, open, '[/URL]');
  const label = start + open.length;
  return {
    text: `${text.slice(0, start)}${open}${address}[/URL]${text.slice(end)}`,
    selection: { start: label, end: label + address.length },
  };
}

export const addImage = (text: string, selection: TextSelection, address: string): TextEdit =>
  insertAfter(text, selection, `[IMG]${address}[/IMG]`);

/** The forum's own page puts only the id of a long YouTube address into the tag. */
export function addYoutube(text: string, selection: TextSelection, address: string): TextEdit {
  const id = /^https?:\/\/(?:www\.|m\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]+)/i.exec(address);
  return insertAfter(text, selection, `[YOUTUBE]${id?.[1] ?? address}[/YOUTUBE]`);
}

/** The forum's tag expects twitter.com. An address that is not a single tweet stays as it is. */
function tweetAddress(address: string): string {
  const tweet =
    /^https?:\/\/(?:(?:www|mobile|m)\.)?(?:twitter|x)\.com\/(\w+)\/status\/(\d+)(?=[/?#]|$)/i.exec(
      address,
    );
  return tweet ? `https://twitter.com/${tweet[1]}/status/${tweet[2]}` : address;
}

export function addEmbed(
  text: string,
  selection: TextSelection,
  tag: EmbedTag,
  address: string,
): TextEdit {
  const content = tag === 'twitter' ? tweetAddress(address) : address;
  return insertAfter(text, selection, `[${tag}]${content}[/${tag}]`);
}

/** Every selected line becomes an item. */
export function addList(text: string, selection: TextSelection): TextEdit {
  const { start, end } = within(text, selection);
  const lines = text.slice(start, end).split('\n').filter((line) => line.trim());
  if (lines.length === 0) return surround(text, { start: end, end }, LIST_START + LIST_ITEM, LIST_END);
  const items = lines.map((line) => LIST_ITEM + line).join('\n');
  const first = start + LIST_START.length;
  return {
    text: text.slice(0, start) + LIST_START + items + LIST_END + text.slice(end),
    selection: { start: first, end: first + items.length },
  };
}

export const addEmoticon = (text: string, selection: TextSelection, code: string): TextEdit =>
  insertAfter(text, selection, ` ${code} `);

/** A web address that is safe inside a tag, or null when the input is not one. */
export function webAddress(input: string): string | null {
  const value = input.trim();
  const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  if (!/^https?:\/\/[^\s/?#.]+\.[^\s/?#]/i.test(url)) return null;
  return url.replace(/[\s[\]]/g, encodeURIComponent);
}
