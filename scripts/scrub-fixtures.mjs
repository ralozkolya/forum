// Replaces everything that identifies forum members in fixtures/**/*.html, in place.
// It edits the raw text and never re-serializes a page: the parsers are written against the broken markup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures');

// Far above the ids the site has reached, so a fake id is recognisable and never leads to real content.
const FAKE_BASE = { member: 9_000_000, topic: 900_000_000, post: 990_000_000 };
const inFakeRange = (kind, id) => id > FAKE_BASE[kind] && id < FAKE_BASE[kind] + 1_000_000;
// Pages scrubbed earlier have fake topic ids in their ignore links, whose "topic" is a member.
const isFake = (kind, id) => inFakeRange(kind, id) || (kind === 'member' && inFakeRange('topic', id));

const ID_PATTERNS = {
  topic:
    /((?:showtopic=|who_posted\(|[?&;]t=|(?<!act=ignore&(?:amp;)?)(?<=[?&;])topic=|Topic Entry |name='t' value='|name="tid" value="))(\d+)/g,
  post: /(Msg Number |THE POST |entry|link_to_post\(|[?&;]p(?:id)?=|>#(?=\d+<\/a>))(\d+)/g,
  member:
    /(showuser=|[?&;]MID=|&amp;mid=|act=ignore&(?:amp;)?topic=|chatWith\('|\$\("\.h?|\/avatars\/av-|\/photo-|<table [^>]*class="|w3-opacity h|წევრი No\.: )(\d+)/g,
};

const NAME = '((?:(?!<\\/)[^<])+)';
const PROFILE_LINK = new RegExp(`(showuser=)(\\d+)(['"]>)${NAME}(<\\/a>)`, 'g');
const POST_REGION = /(<!-- THE POST \d+ -->)([\s\S]*?)(<!-- THE POST -->)/;
const TOPIC_ROW = /<!-- Begin (?:Pinned )?Topic Entry (\d+) -->[\s\S]*?<!-- End (?:Pinned )?Topic Entry \1 -->/g;
const ROW_TITLE = /(showtopic=)(\d+)(['"][^>]* title=['"]This topic was started[^>]*>)([^<]*)(<\/a>)/;
const LAST_POST_TITLE =
  /(showtopic=)(\d+)(&amp;view=get(?:last|new)post' title=')((?:(?! ?Go to the )[^'])*)( ?Go to the first unread post'>)([^<]*)(<\/a>)/g;
// Written by the moderators of the forum.
const FORUM_RULES = /(?<=<!-- Show FAQ\/Forum Rules -->[\s\S]*?<!--SPOILER END-->)[\s\S]*?(?=<!--SPOILER DIV-->)/;
// The list of ignored members does not close the link around a name.
const IGNORED_MEMBER =
  /(<a href="[^"]*showuser=)(\d+)(">)([^<]*)(<\/td>\s*<td[^>]*>)[^<]*(<\/td>\s*<td[^>]*>)[^<]*(<\/td>)/g;
const REPORTED_TOPIC = /(<a href='[^']*showtopic=)(\d+)(&amp;st=\d*&amp;&#35;entry\d+'>)([^<]*)(<\/a>)/g;
const TOPIC_HEADING = /(<div class='maintitle'><img [^\n]*?\/>&nbsp;<b>)([^<]*)(<\/b>)([^<]*)(<\/div>)/;

const PROFILE_NAME = /(<div id="profilename">)([^<]*)(<\/div>)/;
const PROFILE_ROW =
  /(<td class="row3"[^>]*><b>)([^<]*)(<\/b><\/td>\s*<td [^>]*class=['"]row1['"]>)([\s\S]*?)(<\/td>\s*<\/tr>)/g;
const PROFILE_SIGNATURE =
  /(<b>ხელმოწერა<\/b><\/td>\s*<td [^>]*>)([\s\S]*)(<\/td>\s*<\/tr>\s*(?:<!--\{WARN_LEVEL\}-->|<tr>\s*<td class="row3"[^>]*><b>გაფრთხილებების დონე<\/b>))/;
const NO_INFORMATION = '<i>ინფორმაცია არ არის</i>';

const SITE_RANK = /^(?:(?:Junior|Super|Crazy|Super Crazy) )?Member(?: \++)?$/;
const PROFILE_LABEL = /^(?:ჯგუფი|წერილები|წევრი No\.|რეგისტრ\.):/;
const DEFAULT_SPOILER_LABEL = '» სპოილერის ნახვისთვის დააწკაპუნეთ აქ «';
const ATTACHMENT_LABEL = 'მიმაგრებული სურათი';
const BODY_COMMENT =
  /^<!--(?:QuoteEnd|QuoteEEnd|c2|ec2|sql[23]|html[23]|wEnd|wEEnd|SPOILER DIV|endemo|emo&[^<>\s]*)-->$/;
const SAFE_ATTRIBUTES = new Set(
  'align allowfullscreen allowtransparency async border cellpadding cellspacing charset class color frameborder height rel scrolling size style target type width'.split(
    ' ',
  ),
);

const counts = {
  members: 0,
  'names without an id': 0,
  topics: 0,
  posts: 0,
  links: 0,
  images: 0,
  embeds: 0,
  'text characters': 0,
};

// mulberry32 with a fixed seed: the filler depends only on how many characters came before it.
let state = 0x5eed;
function random(limit) {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * limit);
}

const range = (first, last) =>
  Array.from({ length: last.codePointAt(0) - first.codePointAt(0) + 1 }, (_, i) =>
    String.fromCodePoint(first.codePointAt(0) + i),
  );
const ALPHABETS = [
  [/\p{Nd}/u, range('0', '9')],
  [/[\u1c90-\u1cbf]/, range('\u1c90', '\u1cb0')],
  [/\p{Script=Georgian}/u, range('ა', 'ჰ')],
  [/(?=\p{Lu})\p{Script=Cyrillic}/u, range('А', 'Я')],
  [/(?=\p{L})\p{Script=Cyrillic}/u, range('а', 'я')],
  [/\p{Lu}/u, range('A', 'Z')],
  [/\p{L}/u, range('a', 'z')],
];

function fillerFor(char) {
  const alphabet = ALPHABETS.find(([pattern]) => pattern.test(char))?.[1];
  return alphabet ? alphabet[random(alphabet.length)] : char;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', laquo: '«', raquo: '»' };
const UNIT = /&(?:#(\d+)|#x([0-9a-f]+)|([a-z][a-z0-9]*));|[\s\S]/giu;

// A text as [source, character] pairs, where one entity is one character.
function units(raw) {
  return [...raw.matchAll(UNIT)].map(([source, dec, hex, name]) => {
    if (dec || hex) return [source, String.fromCodePoint(parseInt(dec ?? hex, dec ? 10 : 16))];
    return [source, name ? (ENTITIES[name] ?? source) : source];
  });
}

const decode = (raw) => units(raw).map(([, char]) => char).join('');
const nameKey = (raw) => decode(raw).replace(/\s+/g, ' ').trim();

function encodeLike(source, char, replacement) {
  if (replacement === char || !/^&#/.test(source)) return replacement === char ? source : replacement;
  return `&#${replacement.codePointAt(0)};`;
}

function scramble(raw) {
  return units(raw)
    .map(([source, char]) => {
      if (char.length > 2) return source;
      const replacement = fillerFor(char);
      if (/[\p{L}\p{Nd}]/u.test(char)) counts['text characters']++;
      return encodeLike(source, char, replacement);
    })
    .join('');
}

// Texts that recur (titles, descriptions, member titles) get the same filler everywhere.
const phrases = new Map();
const usedPhrases = new Set();
const topicTitles = new Map();
const topicTitleTexts = new Set();

function phraseFiller(text) {
  let filler = phrases.get(text);
  if (filler) return filler;
  const chars = [...text];
  for (let attempt = 0; attempt < 1000; attempt++) {
    filler = chars.map(fillerFor);
    const joined = filler.join('');
    if (!usedPhrases.has(joined) && !topicTitleTexts.has(joined)) break;
  }
  phrases.set(text, filler);
  usedPhrases.add(filler.join(''));
  counts['text characters'] += chars.filter((char) => /[\p{L}\p{Nd}]/u.test(char)).length;
  return filler;
}

function phrase(raw, topicId) {
  const all = units(raw);
  const text = all.map(([, char]) => char).join('');
  const start = [...text].length - [...text.trimStart()].length;
  const trimmed = text.trim();
  if (!trimmed) return raw;
  const fullTitle = topicTitles.get(topicId);
  const shortened = trimmed.replace(/\.\.\.$/, '');
  const filler =
    !phrases.has(trimmed) && fullTitle !== trimmed && fullTitle?.startsWith(shortened)
      ? [...phraseFiller(fullTitle).slice(0, [...shortened].length), '.', '.', '.']
      : phraseFiller(trimmed);
  return all
    .map(([source, char], i) => encodeLike(source, char, filler[i - start] ?? char))
    .join('');
}

const ids = { member: new Map(), topic: new Map(), post: new Map() };
const nextId = { ...FAKE_BASE };

function fakeId(kind, value) {
  const id = Number(value);
  if (id === 0 || isFake(kind, id)) return value;
  if (!ids[kind].has(id)) {
    ids[kind].set(id, ++nextId[kind]);
    counts[`${kind}s`]++;
  }
  return String(ids[kind].get(id));
}

function replaceIds(html) {
  return Object.entries(ID_PATTERNS).reduce(
    (text, [kind, pattern]) => text.replace(pattern, (_, before, id) => before + fakeId(kind, id)),
    html,
  );
}

const FAKE_NAME = /^(?:user|unlinked)\d+$/;
const memberOfName = new Map();
const unlinkedNames = new Map();
const entityNames = new Map();
let nextUnlinked = 0;

// Some pages escape a character of a name that others print as is, so such names keep one.
function fakeName(raw, memberId = memberOfName.get(nameKey(raw))) {
  const key = nameKey(raw);
  if (!key) return raw;
  let base;
  if (memberId !== undefined) base = `user${Number(fakeId('member', memberId)) - FAKE_BASE.member}`;
  else {
    if (!unlinkedNames.has(key)) {
      unlinkedNames.set(key, `unlinked${++nextUnlinked}`);
      counts['names without an id']++;
    }
    base = unlinkedNames.get(key);
  }
  const special = entityNames.get(key);
  if (!special) return base;
  return `${base}${units(raw).find(([, char]) => char === special)[0]}x`;
}

const MONTHS =
  'January February March April May June July August September October November December'.split(' ');

const profiles = new Map();
function profile(memberId) {
  if (!profiles.has(memberId)) {
    profiles.set(memberId, {
      posts: 100 + random(40_000),
      joined: `${1 + random(28)}-${MONTHS[random(12)]} ${String(4 + random(12)).padStart(2, '0')}`,
    });
  }
  return profiles.get(memberId);
}

const MONTHS_SHORT = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const fakeTimes = (html) =>
  html.replace(/\d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}/g, () => {
    const clock = [random(24), random(60)].map((part) => String(part).padStart(2, '0')).join(':');
    return `${1 + random(28)} ${MONTHS_SHORT[random(12)]} ${2017 + random(9)}, ${clock}`;
  });

// Far above the forums the site has.
const FAKE_FORUM_BASE = 9000;
const forums = new Map();
const fakeForum = (html) =>
  html.replace(/((?:[?&;]f|showforum)=)(\d+)('>)([^<]*)(<\/a>)/g, (whole, before, id, close, name, end) => {
    if (id === '0') return whole;
    if (!forums.has(id)) forums.set(id, FAKE_FORUM_BASE + forums.size + 1);
    return before + forums.get(id) + close + phrase(name) + end;
  });

const links = new Map();
const images = new Map();
let nextLink = 0;
let nextImage = 0;

function numbered(map, url, make) {
  if (!map.has(url)) map.set(url, make());
  return map.get(url);
}

const digitsOnly = (text) => text.replace(/\d/g, () => String(random(10)));

function siteUrl(url) {
  return replaceIds(url).replace(/([?&;](?:hl|highlite|keywords|namesearch)=)([^&#]*)/g, (_, key, value) => {
    let text = value;
    try {
      text = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {}
    return key + encodeURIComponent(scramble(text)).replace(/%20/g, '+');
  });
}

const SITE_URL = /^(?:(?:https?:)?\/\/(?:www\.)?forum\.ge(?=[/?#]|$)|[?/](?!\/)|index\.php)/i;

function linkUrl(url) {
  if (SITE_URL.test(url)) return siteUrl(url);
  counts.links++;
  if (/^mailto:/i.test(url)) return 'mailto:user@example.com';
  return numbered(links, url, () => `https://example.com/link-${++nextLink}`);
}

const scrambleFileName = (name) =>
  name.replace(/^(.*?)((?:\.\w+)?)$/, (_, stem, extension) => scramble(stem) + extension);

function imageUrl(url, forumId) {
  if (/\/html\/emoticons\//.test(url)) return url;
  counts.images++;
  if (/^(?:https?:)?\/\/img\.forum\.ge\//i.test(url)) {
    return numbered(images, url, () =>
      url.replace(/[^/]*$/, (file) => {
        const attachment = /^post-(\d+)-(\d+)(.*)$/.exec(file);
        if (!attachment) return scrambleFileName(file);
        // The site puts the forum id, not a member id, into attachment names.
        const [, owner, time, extension] = attachment;
        const id = owner === forumId ? owner : fakeId('member', owner);
        return `post-${id}-${digitsOnly(time)}${extension}`;
      }),
    );
  }
  if (SITE_URL.test(url)) return siteUrl(url);
  return numbered(images, url, () => {
    const extension = /\.(\w{3,4})(?=[?#]|$)/.exec(url)?.[1] ?? 'jpg';
    return `https://example.com/image-${++nextImage}.${extension}`;
  });
}

function facebookPath(url) {
  return url.replace(/^(https?(?::|%3A)(?:\/|%2F){2}[^/%]+)(.*)$/i, (_, origin, rest) => {
    const kept = /%[0-9a-f]{2}|\b(?:reel|watch|videos|share|posts|permalink|php|v|r)\b|[\s\S]/gi;
    return origin + rest.replace(kept, (part) => (part.length > 1 || /^[vr]$/.test(part) ? part : fillerFor(part)));
  });
}

function embedUrl(url) {
  counts.embeds++;
  if (/(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i.test(url)) {
    return url.replace(/(\/embed\/|\/v\/|[?&]v=|youtu\.be\/)([\w-]+)/, (_, before) => before + scramble('aB3dE6gH9jK'));
  }
  if (/facebook\.com\/plugins\//i.test(url)) {
    return url.replace(/([?&;]href=)([^&#]+)/, (_, key, target) => key + facebookPath(target));
  }
  if (/(?:twitter|x)\.com\/[^/]+\/status\/\d+/i.test(url)) {
    return url.replace(/\/[^/]+\/status\/(\d+)/, (_, id) => `/user/status/${digitsOnly(id)}`);
  }
  return `https://example.com/embed-${++nextLink}`;
}

function bodyTag(tag, forumId) {
  const name = /^<\/?([a-z0-9]+)/i.exec(tag)[1].toLowerCase();
  if (tag.startsWith('</')) return tag;
  if (/^<script\b[^>]*src="https:\/\/platform\.twitter\.com\/widgets\.js"/.test(tag)) return tag;
  if (name === 'img' && /\/html\/emoticons\//.test(tag)) return tag;
  return tag.replace(/(\s([a-z-]+)=)(?:"([^"]*)"|'([^']*)')/gi, (whole, before, attribute, double, single) => {
    const key = attribute.toLowerCase();
    const value = double ?? single;
    const quote = double === undefined ? "'" : '"';
    if (SAFE_ATTRIBUTES.has(key) || (key === 'id' && /^(?:QUOTE|CODE|w)$/.test(value))) return whole;
    if (key === 'alt' && (value === '' || value === 'user posted image')) return whole;
    let replaced;
    if (key === 'href') {
      replaced = /(?:twitter|x)\.com\/[^/]+\/status\/\d+/i.test(value) && quote === '"' ? embedUrl(value) : linkUrl(value);
    } else if (key === 'src' || key === 'data') {
      replaced = name === 'img' ? imageUrl(value, forumId) : embedUrl(value);
    } else if (name === 'param' && /^https?:|^\/\//.test(value)) replaced = embedUrl(value);
    else if (key === 'name') return whole;
    else if (key === 'alt' || key === 'title') {
      const extension = /\.\w{3,4}$/.exec(value)?.[0] ?? '';
      replaced = phrase(value.slice(0, value.length - extension.length)) + extension;
    } else replaced = scramble(value);
    return `${before}${quote}${replaced}${quote}`;
  });
}

const BBCODE = /(\[\/?(?:IMG|URL|QUOTE|CODE|SPOILER|B|I|U|S)\])/i;

const bodyText = (text) =>
  text
    .split(BBCODE)
    .map((part, i) => (i % 2 ? part : scramble(part)))
    .join('');

const quoteComment = (source) => {
  const parts = /^([\s\S]*)(\+[^+]*\d[^+]*)$/.exec(source);
  return parts ? fakeName(parts[1]) + parts[2] : fakeName(source);
};

const BODY_TOKEN = new RegExp(
  [
    '<!--QuoteBegin(?<quote>-(?!->)(?:(?!-->)[\\s\\S])*)?-->(?<quoteHead>[\\s\\S]*?)<!--QuoteEBegin-->',
    '<!--SPOILER BEGIN-->(?<spoiler>[\\s\\S]*?)<!--SPOILER END-->',
    '(?<fixed><!--(?:c1|sql|html)-->[\\s\\S]*?<!--(?:ec1|sql1|html1)-->|<!--wBegin-->[\\s\\S]*?<!--wEBegin-->)',
    '(?<editHead><span class=[\'"]edit[\'"]>\\s*This post has been edited by <b>)(?<editor>[^<]*)(?<editTail><\\/b> on [^<]*<\\/span>)',
    `(?<label><span class=['"]edit['"]>${ATTACHMENT_LABEL}<\\/span>)`,
    '(?<comment><!--[\\s\\S]*?-->)',
    '(?<tag><\\/?[a-z][^>]*>?)',
    '(?<text>[^<]+|<)',
  ].join('|'),
  'gi',
);

function scrubBody(body, forumId) {
  return body.replace(BODY_TOKEN, (token, ...rest) => {
    const g = rest.at(-1);
    if (g.quoteHead !== undefined) {
      const head = g.quoteHead.replace(
        /(QUOTE<\/b> *\()([^<]*?)((?: (?:@|&#0?64;) [^<]*?\d:\d\d ?)?\))/,
        (_, before, name, after) => before + fakeName(name) + after,
      );
      return `<!--QuoteBegin${g.quote ? `-${quoteComment(g.quote.slice(1))}` : ''}-->${head}<!--QuoteEBegin-->`;
    }
    if (g.spoiler !== undefined) {
      const id = /openClose\('(\w+)'\)/.exec(g.spoiler)?.[1];
      const fake = id && [...id].map(() => random(16).toString(16)).join('');
      const label = g.spoiler.replace(/(<u>)([\s\S]*?)(<\/u>)/, (whole, before, text, after) =>
        decode(text) === DEFAULT_SPOILER_LABEL ? whole : before + scrubBody(text, forumId) + after,
      );
      return `<!--SPOILER BEGIN-->${id ? label.replaceAll(id, fake) : label}<!--SPOILER END-->`;
    }
    if (g.editor !== undefined) return g.editHead + fakeName(g.editor) + g.editTail;
    if (g.fixed || g.label) return token;
    if (g.comment) {
      if (!BODY_COMMENT.test(token)) throw new Error(`Unknown comment in a post: ${token.slice(0, 40)}`);
      return token;
    }
    if (g.tag) return bodyTag(token, forumId);
    return g.text ? bodyText(token) : token;
  });
}

// The site itself writes this as the link text of every embedded tweet.
const TWEET_TEXT = 'embed tweet';

function scrubPost(body, forumId) {
  return body
    .split(new RegExp(`(?<=>)(${TWEET_TEXT})(?=</a>)`))
    .map((part) => (part === TWEET_TEXT ? part : scrubBody(part, forumId)))
    .join('');
}

function scrubRow(row, topicId) {
  return row
    .replace(ROW_TITLE, (_, a, id, b, title, c) => a + id + b + phrase(title, id) + c)
    .replace(/(<br \/><span class='desc'>)([^<]*)(<\/span>)/, (_, a, text, b) => a + phrase(text) + b)
    .replace(
      /(<\/div>\s*<\/td>\s*<td align='center' class='w3-hide-small row\d'>)([^<]+)(<\/td>)/,
      (_, a, name, b) => a + fakeName(name) + b,
    )
    .replace(/(Last Post by:<\/a> <b>)([^<]+)(<\/b>)/, (_, a, name, b) => a + fakeName(name) + b)
    .replace(/(<\/a> by )([^<\s][^<]*?)(\s*<\/div>)/, (_, a, name, b) => a + fakeName(name) + b);
}

function scrubPostHeader(header) {
  const memberId = /showuser=(\d+)/.exec(header)?.[1];
  return header
    .replace(/(paste\(')([^']*)('\)">)([^<]*)(<\/a>)/g, (_, a, pasted, b, name, c) =>
      a + fakeName(pasted, memberId) + b + fakeName(name, memberId) + c,
    )
    .replace(/(<span class='unreg'>)([^<]+)(<\/span>)/g, (_, a, name, b) => a + fakeName(name) + b)
    .replace(
      /(<span class='(?:normalname|unreg)'>.*?<\/span><br>\s*(?:<span class='postdetails'>\s*)?)([^<]*?)(\s*<br \/>)/g,
      (whole, a, title, b) => {
        const text = decode(title).trim();
        return !text || SITE_RANK.test(text) || PROFILE_LABEL.test(text) ? whole : a + phrase(title) + b;
      },
    )
    .replace(/(წერილები: )(\d+)/g, (_, label) => label + profile(memberId).posts)
    .replace(/(რეგისტრ\.: )([^<]*)/g, (_, label) => label + profile(memberId).joined);
}

const keep = (value) => value;
const PROFILE_VALUES = {
  'ჯამური პოსტების რაოდენობა': (value, memberId) =>
    value
      .replace(/<b>[1-9]\d*<\/b>/, () => `<b>${profile(memberId).posts}</b>`)
      .replace(/\d+\.\d+(?=%)/, () => `0.0${random(10)}`),
  'შეტყობინება დღეში': (value) =>
    value.replace(/<b>[1-9][\d.]*<\/b>/, () => `<b>${1 + random(9)}.${1 + random(9)}</b>`),
  დარეგისტრირებულია: (_, memberId) => `<b>${profile(memberId).joined}</b>`,
  'ყველაზე აქტიური': (value) =>
    fakeForum(value)
      .replace(/(<br \/>)[1-9]\d*/, (_, before) => before + (10 + random(90)))
      .replace(/[1-9]\d*(?=%)/, () => String(10 + random(80))),
  'მომხმარებლის ლოკალური დრო': fakeTimes,
  სტატუსი: (value) =>
    fakeForum(value).replace(/(<a href=[^>]*>)([^<]*)(<\/a>)/g, (_, a, text, b) => a + phrase(text) + b),
  'Last Activity:': fakeTimes,
  'Last Post': fakeTimes,
  'Last Action': (value) => fakeTimes(fakeForum(value)),
  ელფოსტა: keep,
  Skype: scramble,
  'ICQ Number': scramble,
  'Yahoo Identity': scramble,
  'MSN Identity': scramble,
  'პირადი მიმოწერა': keep,
  'საწყისი გვერდი': (value) => {
    const url = linkUrl(/href=['"]([^'"]*)/.exec(value)?.[1] ?? value);
    return `<a href='${url}' target='_blank'>${url}</a>`;
  },
  'დაბადების თარიღი': () => `${1 + random(28)} ${MONTHS[random(12)]} ${1960 + random(40)}`,
  ადგილმდებარეობა: scrubBody,
  ინტერესები: scrubBody,
  'სქესი:': keep,
  ჯგუფი: keep,
  'მომხმარებლის სტატუსი': (value) => (SITE_RANK.test(decode(value).trim()) ? value : phrase(value)),
  ავატარი: (value) => bodyTag(value),
  ხელმოწერა: keep,
  // Shown to members on their own profile.
  'გაფრთხილებების დონე': (value) => value.replace(/(?<=>)\d+(?=<\/a>)/, '0'),
};

function scrubProfile(html) {
  const name = PROFILE_NAME.exec(html)?.[2];
  if (name === undefined) return html;
  if (!PROFILE_SIGNATURE.test(html)) throw new Error('No signature row in a profile');
  const memberId = /[?&;]MID=(\d+)/.exec(html)?.[1];
  return html
    .replace(/(<title>)([\s\S]*?)( - [^<-]*<\/title>)/, (_, a, title, b) => a + fakeName(title, memberId) + b)
    .replace(PROFILE_NAME, (_, a, shown, b) => a + fakeName(shown, memberId) + b)
    .replace(/(<img src=")([^"]*)(" border="0" alt="User Photo")/g, (_, a, url, b) => a + imageUrl(url) + b)
    .replace(PROFILE_SIGNATURE, (_, a, signature, b) => a + scrubBody(signature) + b)
    .replace(PROFILE_ROW, (whole, a, label, b, value, c) => {
      const scrub = PROFILE_VALUES[label];
      if (!scrub) throw new Error(`Unknown profile row: ${label}`);
      return value === '' || value === NO_INFORMATION ? whole : a + label + b + scrub(value, memberId) + c;
    });
}

function scrubPoll(html) {
  return html.replace(/<form action="[^"]*act=Poll[^"]*"[^>]*>[\s\S]*?<\/form>/, (form) =>
    form
      .replace(/(<td colspan='3' align='center'><b>)([^<]*)(<\/b>)/, (_, a, text, b) => a + phrase(text) + b)
      .replace(/(<td class='row1'>)(?! \[ <b>)([^<]+)(<\/td>)/g, (_, a, text, b) => a + phrase(text) + b)
      .replace(/(name="poll_vote"[^>]*>&nbsp;<strong>)([^<]*)(<\/strong>)/g, (_, a, text, b) => a + phrase(text) + b),
  );
}

// Whose account saved the page, when, and what was waiting for it.
function scrubAccount(html) {
  return html
    .replace(/(you are now logged in as: )([^<]*)(<br)/, (whole, a, name, b) =>
      FAKE_NAME.test(name) ? whole : a + fakeName(name) + b,
    )
    .replace(/([?&;]keywords=)[^&"]*([^"]*"><strong>)([^<]*)(<\/strong>)/, (whole, a, b, name, c) => {
      if (FAKE_NAME.test(name)) return whole;
      const fake = fakeName(name);
      return a + fake + b + fake + c;
    })
    .replace(/(?<=(?:ახლა არის|თქვენი უკანასკნელი შემოსვლის დროა): )[^<]*/g, '1 Jan 2020, 12:00 ')
    .replace(/(?<=act=Msg&amp;CODE=01'>)\d+(?= ახალი)/, '0')
    .replace(/tgbday=\d+&tggender=\d+/, 'tgbday=00000&tggender=0');
}

const scrubModeration = (html) =>
  html
    .replace(IGNORED_MEMBER, (_, a, id, b, name, c, d, e) => {
      const joined = `${2004 + random(12)}-${String(1 + random(12)).padStart(2, '0')}-${String(1 + random(28)).padStart(2, '0')}`;
      return a + id + b + fakeName(name, id) + c + joined + d + profile(id).posts + e;
    })
    .replace(REPORTED_TOPIC, (_, a, id, b, title, c) => a + id + b + phrase(title, id) + c);

function scrubChrome(html, topicId) {
  let text = scrubModeration(scrubAccount(scrubProfile(html))).replace(TOPIC_ROW, scrubRow).replace(FORUM_RULES, (rules) => scrubBody(rules));
  text = text.replace(
    /<!--Begin Msg Number \d+-->[\s\S]*$/,
    (header) => scrubPostHeader(header),
  );
  text = text.replace(LAST_POST_TITLE, (_, a, id, b, full, c, title, d) =>
    a + id + b + (full ? phrase(full, id) : full) + c + phrase(title, id) + d,
  );
  if (topicId) {
    text = text
      .replace(/(<title>)([\s\S]*?)( -> [^<]*<\/title>)/, (_, a, title, b) => a + phrase(title, topicId) + b)
      .replace(TOPIC_HEADING, (_, a, title, b, description, c) => {
        const parts = /^(,\s*)?([\s\S]*)$/.exec(description);
        return a + phrase(title, topicId) + b + (parts[1] ?? '') + phrase(parts[2]) + c;
      });
    text = scrubPoll(text);
  }
  text = text
    .replace(PROFILE_LINK, (whole, a, id, b, name, c) =>
      nameKey(name) === 'პროფილი' ? whole : a + id + b + fakeName(name, id) + c,
    )
    .replace(/(\bby: )([^<\s][^<]*)(<\/td>)/g, (_, a, name, b) => a + fakeName(name) + b)
    .replace(/(<\/a>\(<b>)(\d+)(<\/b>\))/g, (_, a, age, b) => a + (18 + random(50)) + b)
    .replace(/(property="fb:admins" content=")(\d+)/g, (_, a, id) => a + '0'.repeat(id.length))
    // Cloudflare's request id and time point at whoever saved the page.
    .replace(/(params=\{r:'|\?ray=)([0-9a-f]+)/g, (_, a, ray) => a + '0'.repeat(ray.length))
    .replace(/(,t:')([\w+/=]+)(?='\})/g, '$1MDAwMDAwMDAwMA==');
  return replaceIds(text);
}

function scrubPage(html) {
  const topicId = /name='t' value='(\d+)'/.exec(html)?.[1];
  const forumId = /name='f' value='(\d+)'/.exec(html)?.[1];
  const parts = html
    .replace(/([?&;]s=|[?&;]auth_key=|name='s' value='|name='auth_key' value=')[0-9a-f]{32}/g, (_, before) => before + '0'.repeat(32))
    .split(POST_REGION);
  let result = '';
  for (let i = 0; i < parts.length; i += 4) {
    result += scrubChrome(parts[i], topicId);
    if (i + 1 < parts.length) {
      result += replaceIds(parts[i + 1]) + scrubPost(parts[i + 2], forumId) + parts[i + 3];
    }
  }
  return result;
}

// Names and full titles are needed before the first replacement, whichever page they are on.
function learn(html) {
  const learnName = (raw, id) => {
    const key = nameKey(raw);
    if (id && !memberOfName.has(key)) memberOfName.set(key, id);
    const special = units(raw).find(([source, char]) => source.length > 1 && /[-<>&']/.test(char));
    if (special) entityNames.set(key, special[1]);
  };
  for (const [, , id, , name] of html.matchAll(PROFILE_LINK)) {
    if (nameKey(name) !== 'პროფილი') learnName(name, id);
  }
  const profileName = PROFILE_NAME.exec(html)?.[2];
  if (profileName) learnName(profileName, /[?&;]MID=(\d+)/.exec(html)?.[1]);
  for (const chunk of html.split(/<!--Begin Msg Number /).slice(1)) {
    const id = /showuser=(\d+)/.exec(chunk.split('<!-- THE POST ')[0])?.[1];
    for (const [, name] of chunk.matchAll(/paste\('([^']*)'\)/g)) learnName(name, id);
    for (const [, name] of chunk.matchAll(/<!--QuoteBegin-((?:(?!-->)[\s\S])*)\+[^+]*?-->/g)) learnName(name);
    for (const [, name] of chunk.matchAll(/has been edited by <b>([^<]*)<\/b>/g)) learnName(name);
  }

  const learnTitle = (id, raw) => {
    const title = decode(raw).trim();
    if (!title) return;
    topicTitleTexts.add(title);
    if (!title.endsWith('...') || !topicTitles.has(id)) topicTitles.set(id, title);
  };
  for (const [, , id, , full] of html.matchAll(LAST_POST_TITLE)) learnTitle(id, full);
  for (const [row, id] of html.matchAll(TOPIC_ROW)) learnTitle(id, ROW_TITLE.exec(row)?.[4] ?? '');
  const topicId = /name='t' value='(\d+)'/.exec(html)?.[1];
  if (topicId) learnTitle(topicId, TOPIC_HEADING.exec(html)?.[2] ?? '');
}

// Continues the numbering used in pages that were scrubbed earlier, so adding a page changes no other.
function continueNumbering(html) {
  for (const [kind, pattern] of Object.entries(ID_PATTERNS)) {
    for (const [, , id] of html.matchAll(pattern)) {
      if (inFakeRange(kind, Number(id))) nextId[kind] = Math.max(nextId[kind], Number(id));
    }
  }
  const highest = (pattern) => Math.max(0, ...[...html.matchAll(pattern)].map((match) => Number(match[1])));
  nextUnlinked = Math.max(nextUnlinked, highest(/\bunlinked(\d+)/g));
  nextLink = Math.max(nextLink, highest(/example\.com\/(?:link|embed)-(\d+)/g));
  nextImage = Math.max(nextImage, highest(/example\.com\/image-(\d+)/g));
}

// Post texts are left out: a scrambled one can look like it holds an id.
function isScrubbed(html) {
  const chrome = html.split(POST_REGION).filter((_, i) => i % 4 !== 2).join('');
  const found = Object.entries(ID_PATTERNS).flatMap(([kind, pattern]) =>
    [...chrome.matchAll(pattern)].map(([, , id]) => isFake(kind, Number(id))),
  );
  return found.length > 0 && found.every(Boolean);
}

const files = fs
  .readdirSync(ROOT, { recursive: true })
  .filter((name) => name.endsWith('.html'))
  .sort()
  .map((name) => ({ name, html: fs.readFileSync(path.join(ROOT, name), 'utf8') }));

const pending = files.filter(({ html }) => {
  if (!isScrubbed(html)) return true;
  continueNumbering(html);
  return false;
});
for (const { html } of pending) learn(html);

let written = 0;
for (const { name, html } of pending) {
  const scrubbed = scrubPage(html);
  if (scrubbed === html) continue;
  fs.writeFileSync(path.join(ROOT, name), scrubbed);
  written++;
}

console.log(`${files.length} pages, ${files.length - pending.length} already scrubbed, ${written} rewritten`);
for (const [what, count] of Object.entries(counts)) console.log(`${what}: ${count}`);
