import type { BlockNode, InlineNode, PostEdit, TextMarks } from '@/models/types';

import { parseSiteDate } from './dates';
import { decodeEntities, htmlToText } from './html';
import { absoluteUrl, secureUrl } from './url';

/*
 * IPB closes div.postcolor before every quote/code/warning table and reopens it afterwards, so the
 * markup is not a tree. The comments around each construct are reliable, so this walks the raw
 * tokens and lets those comments, not the div/table tags, drive the nesting.
 */

type BlockContainer = Extract<BlockNode, { type: 'quote' | 'spoiler' | 'notice' }>;

interface Link {
  href: string;
}

interface OpenTag {
  name: string;
  marks: TextMarks;
  link: Link | null;
}

type InlineItem = { link: Link | null } & (
  | { kind: 'text'; text: string; marks: TextMarks }
  | { kind: 'emoticon'; code: string; url: string; scale?: number }
  | { kind: 'break' }
);

interface Frame {
  container: BlockContainer | null;
  blocks: BlockNode[];
  inline: InlineItem[];
  pendingBreaks: number;
  // Tags opened outside a container cannot be closed from inside it.
  tagBase: number;
}

interface Tag {
  name: string;
  closing: boolean;
  attrs: Record<string, string>;
  end: number;
}

const BASE_FONT_PT = 11;
const PX_PER_PT = 4 / 3;

const BLOCK_TAGS = new Set(
  'address article blockquote center dd div dl dt fieldset form h1 h2 h3 h4 h5 h6 hr li ol p pre section table tbody tr ul'.split(
    ' ',
  ),
);

const MARK_TAGS: Record<string, TextMarks> = {
  b: { bold: true },
  strong: { bold: true },
  i: { italic: true },
  em: { italic: true },
  u: { underline: true },
  s: { strike: true },
  strike: { strike: true },
  del: { strike: true },
};

// The sql/html variants come from stock IPB 1.3 and were not seen in the fixtures.
const CODE_MARKERS: Record<string, { ready: string; end: string; done: string }> = {
  c1: { ready: '<!--ec1-->', end: '<!--c2-->', done: '<!--ec2-->' },
  sql: { ready: '<!--sql1-->', end: '<!--sql2-->', done: '<!--sql3-->' },
  html: { ready: '<!--html1-->', end: '<!--html2-->', done: '<!--html3-->' },
};

function readTag(html: string, start: number): Tag | null {
  const head = /^<(\/?)([a-z][a-z0-9:-]*)/i.exec(html.slice(start, start + 40));
  if (!head) return null;
  const attrs: Record<string, string> = {};
  let i = start + head[0].length;
  while (i < html.length && html[i] !== '>') {
    if (/[\s/]/.test(html[i])) {
      i++;
      continue;
    }
    const nameStart = i;
    i++;
    while (i < html.length && !/[\s/>=]/.test(html[i])) i++;
    const name = html.slice(nameStart, i).toLowerCase();
    let next = i;
    while (/\s/.test(html[next] ?? '')) next++;
    let value = '';
    if (html[next] === '=') {
      i = next + 1;
      while (/\s/.test(html[i] ?? '')) i++;
      const quote = html[i];
      const close = quote === '"' || quote === "'" ? html.indexOf(quote, i + 1) : -1;
      if (close >= 0) {
        value = html.slice(i + 1, close);
        i = close + 1;
      } else {
        const valueStart = i;
        while (i < html.length && !/[\s>]/.test(html[i])) i++;
        value = html.slice(valueStart, i);
      }
    }
    attrs[name] ??= decodeEntities(value);
  }
  return { name: head[2].toLowerCase(), closing: head[1] === '/', attrs, end: i + 1 };
}

function parseColor(raw: string | undefined): string | undefined {
  const value = (raw ?? '').trim().toLowerCase();
  if (/^[0-9a-f]{6}$/.test(value)) return `#${value}`;
  if (/^(?:inherit|initial|unset|transparent|currentcolor)$/.test(value)) return undefined;
  return /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{6})|[a-z]+|rgba?\([\d\s.,%]+\))$/.test(value)
    ? value
    : undefined;
}

function parseScale(style: string): number | undefined {
  const size = /(?:^|;)\s*font-size\s*:\s*(\d+(?:\.\d+)?)\s*(pt|px|em|%)/i.exec(style);
  if (!size) return undefined;
  const unit = { pt: BASE_FONT_PT, px: BASE_FONT_PT * PX_PER_PT, em: 1, '%': 100 }[
    size[2].toLowerCase()
  ];
  const scale = Number(size[1]) / (unit ?? 1);
  return Math.round(Math.min(2, Math.max(0.75, scale)) * 100) / 100;
}

function marksOf(tag: Tag): TextMarks {
  const marks: TextMarks = { ...MARK_TAGS[tag.name] };
  const style = tag.attrs.style ?? '';
  const color = parseColor(
    /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style)?.[1] ??
      (tag.name === 'font' ? tag.attrs.color : undefined),
  );
  if (color) marks.color = color;
  const scale = parseScale(style);
  if (scale !== undefined) marks.scale = scale;
  return marks;
}

function sameMarks(a: TextMarks, b: TextMarks): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.color === b.color &&
    a.scale === b.scale
  );
}

const PLAIN_EMBED = {
  type: 'embed',
  videoId: null,
  isVideo: false,
  width: null,
  height: null,
} as const;

function hostOf(url: string): string {
  // The whole authority has to match, so that "host:x@other" is not taken for its first part.
  return /^https:\/\/([^/?#:@]+)(?::\d+)?(?=[/?#]|$)/.exec(url)?.[1].toLowerCase() ?? '';
}

const isOnDomain = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

function tiktokVideoId(url: string): string | null {
  const path = url.replace(/[?#].*$/, '');
  return /\/(?:embed(?:\/v\d+)?|player\/v1|video)\/(\d+)\/?$/.exec(path)?.[1] ?? null;
}

export function embedFromUrl(
  raw: string | undefined,
  size: { width?: string; height?: string } = {},
): BlockNode | null {
  const url = secureUrl(raw);
  if (!url) return null;
  const host = hostOf(url);
  const isHost = (domain: string) => isOnDomain(host, domain);
  const embed = { ...PLAIN_EMBED, url, width: pixels(size.width), height: pixels(size.height) };

  if (isHost('youtube.com') || isHost('youtube-nocookie.com') || isHost('youtu.be')) {
    const id = /(?:\/embed\/|\/v\/|\/shorts\/|[?&]v=|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url)?.[1];
    return {
      ...embed,
      provider: 'youtube',
      url: id ? `https://www.youtube.com/watch?v=${id}` : url,
      videoId: id ?? null,
      isVideo: id !== undefined,
    };
  }
  if (isHost('facebook.com')) {
    const plugin = /\/plugins\/([^?]*)\?(?:.*&)?href=([^&#]+)/.exec(url);
    const target = decodeTarget(plugin?.[2]);
    return {
      ...embed,
      provider: 'facebook',
      url: target ?? url,
      isVideo: target !== null && plugin?.[1] === 'video.php',
    };
  }
  if (isHost('twitter.com') || isHost('x.com')) {
    return { ...embed, provider: 'twitter' };
  }
  if (isHost('tiktok.com')) {
    const videoId = tiktokVideoId(url);
    if (videoId) return { ...embed, provider: 'tiktok', videoId, isVideo: true };
  }
  return { ...embed, provider: 'other' };
}

function decodeTarget(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return secureUrl(decodeURIComponent(value));
  } catch {
    return secureUrl(value);
  }
}

function codeText(html: string): string {
  const text = html
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<br\b[^>]*>\n?/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '');
  return decodeEntities(text)
    .replace(/\u00a0/g, ' ')
    .replace(/^(?:[ \t]*\n)+/, '')
    .trimEnd();
}

function pixels(value: string | undefined): number | null {
  const match = /^\s*(\d+)(?:px)?\s*$/.exec(value ?? '');
  return match && Number(match[1]) > 0 ? Number(match[1]) : null;
}

function buildParagraph(items: InlineItem[]): InlineNode[] {
  const line: InlineItem[] = [];
  const trimEnd = () => {
    const last = line[line.length - 1];
    if (last?.kind !== 'text') return;
    const text = last.text.trimEnd();
    if (text) line[line.length - 1] = { ...last, text };
    else line.pop();
  };
  for (const item of items) {
    const last = line[line.length - 1];
    if (item.kind === 'break') {
      trimEnd();
      line.push(item);
    } else if (item.kind === 'text') {
      const afterSpace =
        !last || last.kind === 'break' || (last.kind === 'text' && last.text.endsWith(' '));
      const text = afterSpace ? item.text.trimStart() : item.text;
      if (!text) continue;
      if (last?.kind === 'text' && last.link === item.link && sameMarks(last.marks, item.marks)) {
        line[line.length - 1] = { ...last, text: last.text + text };
      } else {
        line.push({ ...item, text });
      }
    } else {
      line.push(item);
    }
  }
  trimEnd();

  const nodes: InlineNode[] = [];
  let openLink: Link | null = null;
  let target = nodes;
  for (const item of line) {
    if (item.link !== openLink) {
      openLink = item.link;
      target = nodes;
      if (openLink) {
        target = [];
        nodes.push({ type: 'link', href: openLink.href, children: target });
      }
    }
    if (item.kind === 'break') target.push({ type: 'lineBreak' });
    else if (item.kind === 'emoticon') {
      target.push({
        type: 'emoticon',
        code: item.code,
        url: item.url,
        ...(item.scale && { scale: item.scale }),
      });
    } else if (Object.keys(item.marks).length > 0) {
      target.push({ type: 'text', text: item.text, marks: item.marks });
    } else {
      target.push({ type: 'text', text: item.text });
    }
  }
  return nodes;
}

class BodyBuilder {
  private frames: Frame[] = [this.newFrame(null, 0)];
  private tags: OpenTag[] = [];
  private emoticonCode: string | null = null;
  private pos = 0;

  constructor(private readonly html: string) {}

  build(): BlockNode[] {
    const { html } = this;
    while (this.pos < html.length) {
      const lt = html.indexOf('<', this.pos);
      if (lt < 0) {
        this.text(html.slice(this.pos));
        break;
      }
      if (lt > this.pos) this.text(html.slice(this.pos, lt));
      if (html.startsWith('<!--', lt)) {
        const end = html.indexOf('-->', lt + 4);
        if (end < 0) {
          this.pos = lt + 4;
          continue;
        }
        this.pos = end + 3;
        this.comment(html.slice(lt + 4, end));
        continue;
      }
      const tag = readTag(html, lt);
      if (!tag) {
        this.text('<');
        this.pos = lt + 1;
        continue;
      }
      this.pos = tag.end;
      if (tag.closing) this.closeTag(tag.name);
      else this.openTag(tag);
    }
    while (this.frames.length > 1) this.closeFrame();
    this.flush();
    return this.top.blocks;
  }

  private get top(): Frame {
    return this.frames[this.frames.length - 1];
  }

  private newFrame(container: BlockContainer | null, tagBase: number): Frame {
    return { container, blocks: [], inline: [], pendingBreaks: 0, tagBase };
  }

  private comment(content: string) {
    const quote = /^QuoteBegin(?:-([\s\S]*))?$/.exec(content);
    if (quote) return this.openQuote(quote[1] ?? '');
    if (content.startsWith('emo&')) {
      this.emoticonCode = decodeEntities(content.slice(4)).trim();
      return;
    }
    if (CODE_MARKERS[content]) return this.code(CODE_MARKERS[content]);
    switch (content) {
      case 'QuoteEnd':
        return this.closeContainer('quote');
      case 'wBegin':
        this.skipHeader('<!--wEBegin-->', '<!--wBegin');
        return this.openFrame({ type: 'notice', children: [] });
      case 'wEnd':
        return this.closeContainer('notice');
      case 'endemo':
        this.emoticonCode = null;
        return;
      case 'SPOILER BEGIN': {
        const header = this.skipHeader('<!--SPOILER END-->', '<!--SPOILER BEGIN');
        return this.openFrame({ type: 'spoiler', label: htmlToText(header) || null, children: [] });
      }
      case 'SPOILER DIV': {
        const twin = /^\s*<\/div>\s*<!--SPOILER DIV-->/i.exec(
          this.html.slice(this.pos, this.pos + 80),
        );
        if (twin) this.pos += twin[0].length;
        return this.closeContainer('spoiler');
      }
    }
  }

  // Skips a construct's decorative header, unless its end marker is missing or belongs to another one.
  private skipHeader(marker: string, sibling: string): string {
    const end = this.html.indexOf(marker, this.pos);
    const next = this.html.indexOf(sibling, this.pos);
    if (end < 0 || (next >= 0 && next < end)) return '';
    const header = this.html.slice(this.pos, end);
    this.pos = end + marker.length;
    return header;
  }

  private openQuote(source: string) {
    const header = htmlToText(this.skipHeader('<!--QuoteEBegin-->', '<!--QuoteBegin'));
    const fromComment = /^([\s\S]*)\+([^+]*\d[^+]*)$/.exec(source);
    const fromHeader = /^QUOTE\s*\((.*) @ (.*?)\s*\)$/.exec(header);
    const author = fromComment?.[1] ?? (source || fromHeader?.[1]);
    const date = fromComment?.[2] ?? (source ? undefined : fromHeader?.[2]);
    this.openFrame({
      type: 'quote',
      author: htmlToText(author ?? '') || null,
      date: htmlToText(date ?? '') || null,
      children: [],
    });
  }

  private code({ ready, end, done }: { ready: string; end: string; done: string }) {
    const { html } = this;
    const start = html.indexOf(ready, this.pos);
    if (start >= 0) this.pos = start + ready.length;
    const stop = html.indexOf(end, this.pos);
    const text = codeText(html.slice(this.pos, stop < 0 ? undefined : stop));
    const after = html.indexOf(done, stop);
    this.pos = stop < 0 ? html.length : after < 0 ? stop + end.length : after + done.length;
    this.block({ type: 'code', text });
  }

  private openFrame(container: BlockContainer) {
    this.flush();
    this.frames.push(this.newFrame(container, this.tags.length));
  }

  private closeFrame() {
    this.flush();
    const frame = this.frames.pop();
    if (!frame?.container) return;
    this.tags.length = Math.min(this.tags.length, frame.tagBase);
    this.top.blocks.push({ ...frame.container, children: frame.blocks });
  }

  private closeContainer(type: BlockContainer['type']) {
    if (!this.frames.some((frame) => frame.container?.type === type)) return;
    let closed: string | undefined;
    while (closed !== type) {
      closed = this.top.container?.type;
      this.closeFrame();
    }
  }

  private flush() {
    const frame = this.top;
    const children = buildParagraph(frame.inline);
    if (children.length > 0) frame.blocks.push({ type: 'paragraph', children });
    frame.inline = [];
    frame.pendingBreaks = 0;
  }

  private block(node: BlockNode) {
    this.flush();
    this.top.blocks.push(node);
  }

  private inline(item: InlineItem) {
    const frame = this.top;
    if (frame.pendingBreaks > 1) this.flush();
    else if (frame.pendingBreaks === 1 && frame.inline.length > 0) {
      const link = frame.inline[frame.inline.length - 1].link;
      frame.inline.push({ kind: 'break', link: link === item.link ? link : null });
    }
    frame.pendingBreaks = 0;
    frame.inline.push(item);
  }

  private get marks(): TextMarks {
    const marks: TextMarks = Object.assign({}, ...this.tags.map((tag) => tag.marks));
    if (marks.scale === 1) delete marks.scale;
    return marks;
  }

  private text(raw: string) {
    const text = decodeEntities(raw).replace(/\s+/g, ' ');
    if (!text) return;
    if (text === ' ' && (this.top.pendingBreaks > 0 || this.top.inline.length === 0)) return;
    this.inline({ kind: 'text', text, marks: this.marks, link: this.link });
  }

  private get link(): Link | null {
    for (let i = this.tags.length - 1; i >= 0; i--) {
      if (this.tags[i].link) return this.tags[i].link;
    }
    return null;
  }

  private closeTag(name: string) {
    if (BLOCK_TAGS.has(name)) return this.flush();
    for (let i = this.tags.length - 1; i >= this.top.tagBase; i--) {
      if (this.tags[i].name === name) {
        this.tags.splice(i, 1);
        return;
      }
    }
  }

  private openTag(tag: Tag) {
    const { name, attrs } = tag;
    switch (name) {
      case 'br':
        this.top.pendingBreaks++;
        return;
      case 'img':
        return this.image(attrs);
      case 'script':
      case 'style':
      case 'noscript':
        this.takeContent(name);
        return;
      case 'iframe':
      case 'object':
      case 'video':
        return this.embed(tag);
      case 'embed': {
        const node = embedFromUrl(attrs.src, attrs);
        if (node) this.block(node);
        return;
      }
      case 'blockquote':
        if (/\btwitter-/.test(attrs.class ?? '')) return this.tweet();
        if (/(?:^|\s)tiktok-embed(?:\s|$)/.test(attrs.class ?? '')) return this.tiktok(attrs);
        break;
      case 'a': {
        this.closeTag('a');
        const href = attrs.href?.trim();
        const url = /^mailto:/i.test(href ?? '') ? href : absoluteUrl(href);
        this.tags.push({ name, marks: marksOf(tag), link: url ? { href: url } : null });
        return;
      }
      case 'td':
      case 'th':
        this.text(' ');
        return;
    }
    if (BLOCK_TAGS.has(name)) {
      this.flush();
      if (name === 'li') this.text('• ');
      return;
    }
    if (MARK_TAGS[name] || name === 'span' || name === 'font') {
      this.tags.push({ name, marks: marksOf(tag), link: null });
    }
  }

  private takeContent(name: string): string {
    const close = new RegExp(`</${name}\\s*>`, 'gi');
    close.lastIndex = this.pos;
    const match = close.exec(this.html);
    if (!match) return '';
    const content = this.html.slice(this.pos, match.index);
    this.pos = close.lastIndex;
    return content;
  }

  private embed(tag: Tag) {
    const content = this.takeContent(tag.name);
    const nested =
      /<(?:embed|source|iframe)\b[^>]*?\ssrc=["']?([^"'\s>]+)/i.exec(content)?.[1] ??
      /<param\b[^>]*name=["']?(?:movie|src)\b[^>]*value=["']?([^"'\s>]+)/i.exec(content)?.[1];
    const node = embedFromUrl(
      tag.attrs.src ?? tag.attrs.data ?? (nested && decodeEntities(nested)),
      tag.attrs,
    );
    if (node) this.block(node);
  }

  private tweet() {
    const start = this.pos;
    const content = this.takeContent('blockquote');
    const hrefs = [...content.matchAll(/\shref=["']([^"']+)/gi)].map((m) => decodeEntities(m[1]));
    const url = secureUrl(hrefs.find((href) => /\/status\/\d+/.test(href)) ?? hrefs.pop());
    if (url) this.block({ ...PLAIN_EMBED, provider: 'twitter', url });
    else {
      this.pos = start;
      this.flush();
    }
  }

  private tiktok(attrs: Record<string, string>) {
    const cite = secureUrl(attrs.cite);
    const url = cite && isOnDomain(hostOf(cite), 'tiktok.com') ? cite : null;
    const posted = attrs['data-video-id'] ?? '';
    const videoId = /^\d+$/.test(posted) ? posted : url && tiktokVideoId(url);
    const node: BlockNode | null = videoId
      ? {
          ...PLAIN_EMBED,
          provider: 'tiktok',
          url: url ?? `https://www.tiktok.com/player/v1/${videoId}`,
          videoId,
          isVideo: true,
        }
      : embedFromUrl(url ?? undefined);
    if (!node) return this.flush();
    this.takeContent('blockquote');
    this.block(node);
  }

  private image(attrs: Record<string, string>) {
    const url = secureUrl(attrs.src);
    const code = this.emoticonCode;
    this.emoticonCode = null;
    if (!url) {
      if (code) this.text(code);
      return;
    }
    const fileName = /\/html\/emoticons\/([^/?#]+)\.\w+$/.exec(url)?.[1];
    if (code || fileName) {
      const { scale } = this.marks;
      this.inline({
        kind: 'emoticon',
        code: code || `:${fileName}:`,
        url,
        link: this.link,
        ...(scale && { scale }),
      });
      return;
    }
    this.block({
      type: 'image',
      url,
      width: pixels(attrs.width),
      height: pixels(attrs.height),
      linkUrl: this.link?.href ?? null,
      attachment: /(?:^|\s)attach(?:\s|$)/.test(attrs.class ?? ''),
    });
  }
}

export function parseBody(html: string): BlockNode[] {
  try {
    return new BodyBuilder(html).build();
  } catch {
    const text = htmlToText(String(html ?? ''));
    return text ? [{ type: 'paragraph', children: [{ type: 'text', text }] }] : [];
  }
}

export interface PostBody {
  body: BlockNode[];
  signature: BlockNode[] | null;
  edited: PostEdit | null;
}

const EDIT_LINE =
  /<span class=(["'])edit\1>\s*This post has been edited by <b>([\s\S]*?)<\/b> on ([^<]*)<\/span>/g;
const ATTACHMENT_LABEL = /<strong>\s*<span class=(["'])edit\1>[^<]*<\/span>\s*<\/strong>/g;

// `region` is the raw page HTML between the two "THE POST" comments.
export function parsePostBody(region: string): PostBody {
  let html = region;
  let signature: BlockNode[] | null = null;
  let edited: PostEdit | null = null;

  // Bodies can contain dash lines, so only one directly before a signature div counts.
  const signatureStart = html.lastIndexOf("<div class='signature'>");
  if (signatureStart >= 0) {
    const before = html.slice(0, signatureStart);
    const separator = /-{20}\s*<br\s*\/?>\s*$/.exec(before);
    if (separator) {
      const blocks = parseBody(html.slice(signatureStart));
      signature = blocks.length > 0 ? blocks : null;
      html = before.slice(0, separator.index);
    }
  }

  const editLine = [...html.matchAll(EDIT_LINE)].pop();
  if (editLine) {
    edited = { by: htmlToText(editLine[2]), date: parseSiteDate(editLine[3]) };
    html = html.slice(0, editLine.index) + html.slice(editLine.index + editLine[0].length);
  }

  return { body: parseBody(html.replace(ATTACHMENT_LABEL, '')), signature, edited };
}
