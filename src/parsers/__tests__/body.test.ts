import type { BlockNode, InlineNode } from '@/models/types';

import { parseBody, parsePostBody } from '../body';
import { parseTopic } from '../topic';
import { fixture } from '../../../fixtures/load';

const TABLE = `</div><table border='0' align='center' width='95%' cellpadding='3' cellspacing='1'><tr><td>`;
const END = `</td></tr></table><div class='postcolor'>`;
const quote = (content: string, author?: string, date?: string) =>
  `<!--QuoteBegin${author ? `-${author}+${date} ` : ''}-->${TABLE}<b>QUOTE</b> ${author ? `(${author} @ ${date} )` : ''}</td></tr><tr><td id='QUOTE'><!--QuoteEBegin-->${content}<!--QuoteEnd-->${END}<!--QuoteEEnd-->`;
const code = (content: string) =>
  `<!--c1-->${TABLE}<b>CODE</b> </td></tr><tr><td id='CODE'><!--ec1-->${content}<!--c2-->${END}<!--ec2-->`;
const notice = (content: string) =>
  `<!--wBegin-->${TABLE}<b><span style='color:red'>Warning:</span></b> </td></tr><tr><td id='w'><!--wEBegin-->${content}<!--wEnd-->${END}<!--wEEnd-->`;
const spoiler = (label: string, content: string) =>
  `<!--SPOILER BEGIN--><div class="spoilertop" onClick="openClose('x')"><u>${label}</u></div><div class="spoilermain" id="x" style="display:none"><!--SPOILER END-->${content}<!--SPOILER DIV--></div><!--SPOILER DIV-->`;
const image = (url: string, extra = '') =>
  `<img src='${url}' border='0' ${extra} alt='user posted image' class='linked-image' />`;

const text = (value: string, marks?: object): InlineNode =>
  marks ? { type: 'text', text: value, marks } : { type: 'text', text: value };
const p = (...children: (InlineNode | string)[]): BlockNode => ({
  type: 'paragraph',
  children: children.map((child) => (typeof child === 'string' ? text(child) : child)),
});
const br: InlineNode = { type: 'lineBreak' };

function allBlocks(blocks: BlockNode[]): BlockNode[] {
  return blocks.flatMap((block) => ['quote', 'spoiler', 'notice'].includes(block.type) && 'children' in block
    ? [block, ...allBlocks(block.children as BlockNode[])]
    : [block]);
}

function allInline(blocks: BlockNode[]): InlineNode[] {
  const walk = (nodes: InlineNode[]): InlineNode[] =>
    nodes.flatMap((node) => (node.type === 'link' ? [node, ...walk(node.children)] : [node]));
  return allBlocks(blocks).flatMap((block) => (block.type === 'paragraph' ? walk(block.children) : []));
}

describe('invariants over saved topics', () => {
  test.each([
    ['android', 4, 0, 1, 0],
    ['long-p1', 14, 0, 0, 0],
    ['long-p2', 6, 0, 0, 0],
    ['long-last', 4, 0, 0, 0],
    ['maybe-poll', 7, 0, 0, 0],
    ['movies', 1, 0, 0, 6],
    ['old-code', 2, 3, 0, 0],
    ['old-prog', 15, 0, 0, 0],
    ['poll', 7, 0, 0, 0],
    ['short', 3, 0, 0, 0],
  ])('%s', (name, quotes, codes, notices, spoilers) => {
    const html = fixture(`topic/${name}.html`);
    const raw = [...html.matchAll(/<!-- THE POST \d+ -->([\s\S]*?)<!-- THE POST -->/g)].map((m) => m[1]).join('');
    const { posts } = parseTopic(html, 0);
    const trees = posts.flatMap((post) => [post.body, post.signature ?? []]);
    const blocks = trees.flatMap(allBlocks);
    const inline = trees.flatMap(allInline);
    const count = (type: BlockNode['type']) => blocks.filter((block) => block.type === type).length;
    const inRaw = (pattern: RegExp) => raw.match(pattern)?.length ?? 0;

    expect([count('quote'), count('code'), count('notice'), count('spoiler')]).toEqual([
      quotes,
      codes,
      notices,
      spoilers,
    ]);
    expect(count('quote')).toBe(inRaw(/<!--QuoteBegin/g));
    expect(count('code')).toBe(inRaw(/<!--c1-->/g));
    expect(count('image')).toBe(inRaw(/<img [^>]*class='(?:linked-image|attach)'/g));
    expect(inline.filter((node) => node.type === 'emoticon')).toHaveLength(inRaw(/<!--emo&/g));
    expect(posts.filter((post) => post.signature)).toHaveLength(inRaw(/<div class='signature'>(?!<\/div>)/g));

    for (const node of inline) {
      if (node.type === 'text') {
        expect(node.text).not.toMatch(/<\/?(?:div|table|tr|td|span|br|b|a|img|script|iframe)\b/i);
        expect(node.text).not.toMatch(/\bQUOTE\b|<!--/);
        expect(node.text).not.toBe('');
      }
      if (node.type === 'emoticon') expect(node.url).toMatch(/^https:\/\/forum\.ge\/html\/emoticons\//);
      if (node.type === 'link') expect(node.href).toMatch(/^(?:https?:\/\/|mailto:)/);
    }
    for (const block of blocks) {
      if (block.type === 'image' || block.type === 'embed') expect(block.url).toMatch(/^https:\/\/[^/]/);
      if (block.type === 'paragraph') expect(block.children.length).toBeGreaterThan(0);
    }
  });

  test.each(['android', 'long-p1', 'long-p2', 'long-last', 'maybe-poll', 'movies', 'old-code', 'old-prog', 'poll', 'short'])('no Georgian text of %s is lost', (name) => {
    const html = fixture(`topic/${name}.html`);
    const letters = (value: string) => value.replace(/[^ა-ჰ]/g, '');
    for (const post of parseTopic(html, 0).posts) {
      const region = html.split(`<!-- THE POST ${post.id} -->`)[1].split('<!-- THE POST -->')[0];
      const visible = region
        .replace(/<td><b>QUOTE<\/b>[\s\S]*?<\/td>/g, '')
        .replace(/<span class='edit'>[\s\S]*?<\/span>/g, '')
        .replace(/<!--[\s\S]*?-->|<[^>]*>/g, '');
      const parsed = [post.body, post.signature ?? []]
        .flatMap(allInline)
        .map((node) => (node.type === 'text' ? node.text : ''))
        .join('');
      expect(letters(parsed)).toBe(letters(visible));
    }
  });
});

describe('real posts', () => {
  const post = (file: string, id: number) => {
    const found = parseTopic(fixture(`topic/${file}.html`), 0).posts.find((candidate) => candidate.id === id);
    if (!found) throw new Error(`post ${id} missing`);
    return found;
  };

  test('three levels of quotes with authors', () => {
    const quotes = allBlocks(post('long-p1', 990000034).body).filter((block) => block.type === 'quote');
    expect(quotes.map((block) => block.type === 'quote' && [block.author, block.date])).toEqual([
      ['user224', '7 Nov 2026, 20:08'],
      ['user197', '7 Nov 2026, 20:03'],
      ['user224', '7 Nov 2026, 18:53'],
    ]);
  });

  test('code keeps its layout', () => {
    const { body, edited } = post('old-code', 990000089);
    expect(body[0]).toMatchObject({ type: 'code' });
    const lines = body[0].type === 'code' ? body[0].text.split('\n') : [];
    expect(lines.slice(0, 6)).toEqual([
      'cyr d;',
      '\tesg>>u;',
      '',
      '\tujbqvo (e) ',
      '\t{ ',
      '         feyk 35341 :      ',
    ]);
    expect(lines).toContain('         pdtjztr :vwgr<<"cqruuohxf";');
    expect(edited?.by).toBe('user529');
  });

  test('attachment after the edit line', () => {
    const { body, edited, signature } = post('android', 990000007);
    expect(body[body.length - 1]).toEqual({
      type: 'image',
      url: 'https://img.forum.ge/attach/post-103-3558882993.jpg',
      width: null,
      height: null,
      linkUrl: null,
      attachment: true,
    });
    expect(JSON.stringify(body)).not.toContain('მიმაგრებული');
    expect(edited).toEqual({ by: 'unlinked2<x', date: Date.parse('2017-01-11T14:48:00Z') });
    expect(signature).not.toBeNull();
    expect(JSON.stringify(body)).toContain('----------------------------------------------------');
  });

  test('embeds', () => {
    const embeds = (file: string, id: number) =>
      post(file, id).body.filter((block) => block.type === 'embed');
    expect(embeds('maybe-poll', 990000060)).toEqual([
      {
        type: 'embed',
        provider: 'youtube',
        url: 'https://www.youtube.com/watch?v=nX1bP3hZ7eP',
        videoId: 'nX1bP3hZ7eP',
        isVideo: true,
        width: 640,
        height: 360,
      },
    ]);
    expect(embeds('long-p1', 990000026)).toEqual([
      {
        type: 'embed',
        provider: 'facebook',
        url: 'https://www.facebook.com/reel/5385393375398646',
        videoId: null,
        isVideo: true,
        width: 640,
        height: 360,
      },
    ]);
    expect(embeds('short', 990000133)).toEqual([
      {
        type: 'embed',
        provider: 'twitter',
        url: 'https://twitter.com/user/status/8462190214182215736?s=20',
        videoId: null,
        isVideo: false,
        width: null,
        height: null,
      },
    ]);
  });
});

describe('paragraphs', () => {
  test('one br is a line break, two or more end the paragraph', () => {
    expect(parseBody('a<br />b<br /> <br />c<br><br><br>d')).toEqual([p('a', br, 'b'), p('c'), p('d')]);
  });
  test('trims outer breaks and whitespace', () => {
    expect(parseBody(' <br />\n<br /> a \n b&nbsp;&nbsp;c <br />&nbsp;<br />')).toEqual([p('a b c')]);
    expect(parseBody('&nbsp;<br /> <br />')).toEqual([]);
    expect(parseBody('a <br /> b')).toEqual([p('a', br, 'b')]);
  });
  test('decodes entities and keeps escaped markup as text', () => {
    expect(parseBody('A&#33; &lt;div&gt; &amp;amp; &quot;x&quot; 1 < 2')).toEqual([
      p('A! <div> &amp; "x" 1 < 2'),
    ]);
  });
  test('literal BBCode survives', () => {
    expect(parseBody('[IMG]http://a.b/c.jpg[/IMG]')).toEqual([p('[IMG]http://a.b/c.jpg[/IMG]')]);
  });
});

describe('marks', () => {
  test('nest and unwind', () => {
    expect(parseBody('<b>a<i>b</i></b><u>c</u><s>d</s>e')).toEqual([
      p(
        text('a', { bold: true }),
        text('b', { bold: true, italic: true }),
        text('c', { underline: true }),
        text('d', { strike: true }),
        'e',
      ),
    ]);
  });
  test('colour and size', () => {
    expect(
      parseBody(
        "<span style='color:red'>a</span><font color='#00FF00'>b</font><span style='font-size:22pt;line-height:100%'>c</span><span style='font-size:6pt'>d</span><span style='font-size:40pt'>e</span><span style='font-size:11pt'>f</span><span style='background-color:red'>g</span>",
      ),
    ).toEqual([
      p(
        text('a', { color: 'red' }),
        text('b', { color: '#00ff00' }),
        text('c', { scale: 2 }),
        text('d', { scale: 0.75 }),
        text('e', { scale: 2 }),
        'fg',
      ),
    ]);
  });
  test('inherit into links and tolerate crossed tags', () => {
    expect(parseBody("<b>a <a href='https://x.ge/'>l<i>m</i></a></b>")).toEqual([
      p(text('a ', { bold: true }), {
        type: 'link',
        href: 'https://x.ge/',
        children: [text('l', { bold: true }), text('m', { bold: true, italic: true })],
      }),
    ]);
    expect(parseBody('<b>a<i>b</b>c</i>d')).toEqual([
      p(text('a', { bold: true }), text('b', { bold: true, italic: true }), text('c', { italic: true }), 'd'),
    ]);
  });
  test('an unclosed tag inside a quote does not leak out', () => {
    expect(parseBody(`${quote('<b>q')}after`)).toEqual([
      { type: 'quote', author: null, date: null, children: [p(text('q', { bold: true }))] },
      p('after'),
    ]);
  });
});

describe('links and images', () => {
  test('hrefs become absolute, sessions and scripts are dropped', () => {
    const href = (value: string) => {
      const [link] = allInline(parseBody(`<a href="${value}" onclick="evil()">x</a>`));
      return link.type === 'link' ? link.href : null;
    };
    expect(href('//forum.ge/?showforum=6')).toBe('https://forum.ge/?showforum=6');
    expect(href('/?showtopic=1')).toBe('https://forum.ge/?showtopic=1');
    expect(href('index.php?showtopic=1')).toBe('https://forum.ge/index.php?showtopic=1');
    expect(href('http://forum.ge/?s=0123456789abcdef0123456789abcdef&amp;showtopic=1')).toBe(
      'https://forum.ge/?showtopic=1',
    );
    expect(href('http://example.com/a?b=1&amp;c=2')).toBe('http://example.com/a?b=1&c=2');
    expect(href('javascript:alert(1)')).toBeNull();
    expect(href('data:text/html,x')).toBeNull();
  });
  test('an image splits its paragraph', () => {
    expect(parseBody(`a${image('http://x.ge/i.png', "width='30' height='20'")}<br />b`)).toEqual([
      p('a'),
      { type: 'image', url: 'https://x.ge/i.png', width: 30, height: 20, linkUrl: null, attachment: false },
      p('b'),
    ]);
  });
  test('a thumbnail keeps its link target', () => {
    expect(parseBody(`<a href='https://x.ge/full'>${image('//x.ge/t.png')}</a>`)).toEqual([
      {
        type: 'image',
        url: 'https://x.ge/t.png',
        width: null,
        height: null,
        linkUrl: 'https://x.ge/full',
        attachment: false,
      },
    ]);
  });
  test('emoticons stay inline with the code from the comment', () => {
    expect(
      parseBody("a <!--emo&:lol:--><img src='//forum.ge/html/emoticons/lol.gif' alt='lol.gif' /><!--endemo--> b"),
    ).toEqual([
      p('a ', { type: 'emoticon', code: ':lol:', url: 'https://forum.ge/html/emoticons/lol.gif' }, ' b'),
    ]);
  });
  test('an emoticon takes the size of the text around it', () => {
    const emoticon = "<!--emo&:lol:--><img src='//forum.ge/html/emoticons/lol.gif' /><!--endemo-->";
    expect(
      parseBody(`<span style='font-size:22pt;line-height:100%'>${emoticon} big</span>${emoticon}`),
    ).toEqual([
      p(
        { type: 'emoticon', code: ':lol:', url: 'https://forum.ge/html/emoticons/lol.gif', scale: 2 },
        text(' big', { scale: 2 }),
        { type: 'emoticon', code: ':lol:', url: 'https://forum.ge/html/emoticons/lol.gif' },
      ),
    ]);
  });
});

describe('containers', () => {
  test('nested quotes, with and without author', () => {
    expect(parseBody(`x${quote(`${quote('in')}<br />mid`, 'C++&#045;fan', '7 Nov 2026, 18:53')}<br /><br />out`)).toEqual([
      p('x'),
      {
        type: 'quote',
        author: 'C++-fan',
        date: '7 Nov 2026, 18:53',
        children: [{ type: 'quote', author: null, date: null, children: [p('in')] }, p('mid')],
      },
      p('out'),
    ]);
  });
  test('code preserves whitespace and is not interpreted', () => {
    expect(parseBody(code('<br />if (a&lt;b) {<br />&nbsp;&nbsp;x  = 1;<br />}<br />'))).toEqual([
      { type: 'code', text: 'if (a<b) {\n  x  = 1;\n}' },
    ]);
  });
  test('notice drops its heading', () => {
    expect(parseBody(`${notice('careful')}ok`)).toEqual([{ type: 'notice', children: [p('careful')] }, p('ok')]);
  });
  test('spoiler', () => {
    expect(parseBody(`a${spoiler('&raquo; open &laquo;', `b${spoiler('in', 'c')}`)}d`)).toEqual([
      p('a'),
      {
        type: 'spoiler',
        label: '» open «',
        children: [p('b'), { type: 'spoiler', label: 'in', children: [p('c')] }],
      },
      p('d'),
    ]);
  });
  test('stray and missing closers', () => {
    expect(parseBody(`a</div></div>${quote('b</div>c')}`)).toEqual([
      p('a'),
      { type: 'quote', author: null, date: null, children: [p('b'), p('c')] },
    ]);
    expect(parseBody('<!--SPOILER DIV--></div><!--SPOILER DIV-->a<!--QuoteEnd-->b')).toEqual([p('ab')]);
    expect(parseBody('<!--QuoteBegin--><!--QuoteEBegin-->a')).toEqual([
      { type: 'quote', author: null, date: null, children: [p('a')] },
    ]);
  });
});

describe('embeds and dropped markup', () => {
  test('other iframes and objects', () => {
    expect(parseBody('<iframe src="http://player.vimeo.com/video/1"></iframe>')).toEqual([
      {
        type: 'embed',
        provider: 'other',
        url: 'https://player.vimeo.com/video/1',
        videoId: null,
        isVideo: false,
        width: null,
        height: null,
      },
    ]);
    expect(
      parseBody(
        '<object width="1"><param name="movie" value="http://www.youtube.com/v/aB3dE6gH9jK&hl=en"></param></object>',
      ),
    ).toMatchObject([{ provider: 'youtube', videoId: 'aB3dE6gH9jK', isVideo: true }]);
  });
  test('only the Facebook video plugin is a video', () => {
    const target = 'href=https%3A%2F%2Fwww.facebook.com%2Fpage%2Fvideos%2F12%2F';
    const frame = (path: string, size = '') =>
      parseBody(`<iframe src="https://www.facebook.com/${path}"${size}></iframe>`);
    expect(frame(`plugins/video.php?${target}`, ' width="267" height="476"')).toMatchObject([
      { isVideo: true, url: 'https://www.facebook.com/page/videos/12/', width: 267, height: 476 },
    ]);
    expect(frame(`plugins/video.php?${target}`, ' width="100%"')).toMatchObject([
      { isVideo: true, width: null, height: null },
    ]);
    expect(frame(`plugins/post.php?${target}`)).toMatchObject([{ isVideo: false }]);
    expect(frame('plugins/video.php?show_text=0')).toMatchObject([{ isVideo: false }]);
    expect(frame('page/videos/12/')).toMatchObject([{ isVideo: false }]);
  });
  test('an encoded Facebook target is unwrapped', () => {
    expect(
      parseBody(
        '<iframe src="https://www.facebook.com/plugins/video.php?height=1&amp;href=https%3A%2F%2Fwww.facebook.com%2Fwatch%2F%3Fv%3D12&amp;show_text=0"></iframe>',
      ),
    ).toMatchObject([{ provider: 'facebook', url: 'https://www.facebook.com/watch/?v=12' }]);
  });
  describe('TikTok', () => {
    const ID = '1234567890123456789';
    const URL = `https://www.tiktok.com/@some.user/video/${ID}`;
    const SCRIPT = '<script async src="https://www.tiktok.com/embed.js"></script>';
    const quote = (attrs: string) =>
      parseBody(`a<blockquote class="tiktok-embed" ${attrs}><section></section></blockquote>${SCRIPT}<br />b`);
    const video = (url = URL) => ({
      type: 'embed',
      provider: 'tiktok',
      url,
      videoId: ID,
      isVideo: true,
      width: null,
      height: null,
    });

    test.each([
      ['both attributes', `cite="${URL}" data-video-id="${ID}"`, URL],
      ['only the address', `cite="${URL}?lang=en"`, `${URL}?lang=en`],
      ['an unusable id', `cite="${URL}" data-video-id="12/../x"`, URL],
      ['only the id', `data-video-id="${ID}"`, `https://www.tiktok.com/player/v1/${ID}`],
      [
        'a foreign address',
        `cite="https://tiktok.com.evil.example/video/1" data-video-id="${ID}"`,
        `https://www.tiktok.com/player/v1/${ID}`,
      ],
    ])('a block with %s is a video', (_, attrs, url) => {
      expect(quote(attrs)).toEqual([p('a'), video(url), p('b')]);
    });

    test.each([
      '',
      'data-video-id="12a"',
      `cite="https://eviltiktok.com/@u/video/${ID}"`,
      `cite="https://www.tiktok.com:x@evil.example/video/${ID}"`,
      'cite="javascript:alert(1)" data-video-id="x"',
    ])('a block with nothing usable (%s) is dropped', (attrs) => {
      expect(quote(attrs)).toEqual([p('a'), p('b')]);
    });

    test('an address without a video is a plain card', () => {
      const url = 'https://www.tiktok.com/@some.user';
      const card = { provider: 'other', url, videoId: null, isVideo: false };
      expect(quote(`cite="${url}"`)).toMatchObject([p('a'), card, p('b')]);
      expect(parseBody(`<iframe src="${url}"></iframe>`)).toMatchObject([card]);
    });

    test.each(['embed/v2/', 'player/v1/', 'embed/'])('an iframe of %s is a video', (path) => {
      const url = `https://www.tiktok.com/${path}${ID}`;
      expect(parseBody(`<iframe src="${url}?autoplay=1"></iframe>`)).toEqual([video(`${url}?autoplay=1`)]);
    });

    test.each([
      'https://www.tiktok.com/embed/v2/12ab',
      `https://www.tiktok.com/?next=/player/v1/${ID}`,
      `https://tiktok.com.evil.example/embed/v2/${ID}`,
    ])('an iframe of %s is not a video', (url) => {
      expect(parseBody(`<iframe src="${url}"></iframe>`)).toMatchObject([
        { provider: 'other', videoId: null, isVideo: false },
      ]);
    });

    test('tweets and ordinary quotes stay what they were', () => {
      const tweet = 'https://twitter.com/user/status/12';
      expect(
        parseBody(`<blockquote class="twitter-tweet"><a href="${tweet}">x</a></blockquote>`),
      ).toMatchObject([{ provider: 'twitter', url: tweet, isVideo: false }]);
      expect(parseBody(`<blockquote cite="${URL}">a</blockquote>b`)).toEqual([p('a'), p('b')]);
    });
  });
  test('scripts, styles and unknown tags', () => {
    expect(parseBody('a<script>if (1<2) {x("</div>")}</script><style>b{}</style><blink>b</blink>')).toEqual([p('ab')]);
  });
  test('never throws', () => {
    for (const html of ['<', '<!--', '<a href="', '<b', '&#99999999;', '<!--c1-->', '<img>', '</', null]) {
      expect(Array.isArray(parseBody(html as string))).toBe(true);
    }
  });
});

test('signature needs both the dash line and the signature div', () => {
  const region = (separator: string) =>
    ` <div class='postcolor'> hi<br />--------------------<br />there </div>\n<br /><br />${separator}<br />\n<div class='signature'>me &amp; <b>you</b></div>\n`;
  expect(parsePostBody(region('--------------------'))).toEqual({
    body: [p('hi', br, '--------------------', br, 'there')],
    signature: [p('me & ', text('you', { bold: true }))],
    edited: null,
  });
  expect(parsePostBody(region('')).signature).toBeNull();
});
