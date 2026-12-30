import {
  closedTopicError,
  closedTopicPage,
  EDIT_LINK,
  editFormPage,
  emoticonsPage,
  formAgainPage,
  newTopicFormPage,
  NEW_TOPIC_LINK,
  openTopicPage,
  ownPostPage,
  OWN_POST_ID,
  previewPage,
  QUOTE_LINK,
  quoteFormPage,
  replyFormPage,
  REPLY_LINK,
  sentPage,
  withoutFileField,
  withoutSubscribeBox,
} from '@/lib/testing/postingSite';

import { fixture } from '../../../fixtures/load';
import { detectErrorPage, parseFlood } from '../errorPage';
import { parseForum } from '../forum';
import { parseRefreshTarget } from '../html';
import {
  parseEmoticons,
  parsePostingForm,
  parsePostingProblem,
  parsePreview,
} from '../posting';
import { parseTopic } from '../topic';

describe('links to the forms', () => {
  test('are on the pages of a member', () => {
    const topic = parseTopic(openTopicPage(), 0);
    expect(topic.replyUrl).toBe(REPLY_LINK);
    expect(topic.posts[1].quoteUrl).toBe(QUOTE_LINK);
    expect(topic.posts.every(({ id, quoteUrl }) => quoteUrl?.endsWith(`&p=${id}`))).toBe(true);
    expect(parseForum(fixture('member/forum.html'), 0).newTopicUrl).toBe(NEW_TOPIC_LINK);
  });

  test('of a closed topic are left out, though the page still has those for quoting', () => {
    expect(closedTopicPage()).toContain('CODE=06');
    const topic = parseTopic(closedTopicPage(), 0);
    expect(topic.replyUrl).toBeNull();
    expect(topic.posts.map(({ quoteUrl }) => quoteUrl).filter(Boolean)).toEqual([]);
  });
});

describe('the link to change a post', () => {
  test('is only at the post that has it', () => {
    const { posts } = parseTopic(ownPostPage(), 2865);
    const own = posts.filter(({ editUrl }) => editUrl !== null);
    expect(own.map(({ id, editUrl }) => [id, editUrl])).toEqual([[OWN_POST_ID, EDIT_LINK]]);
    expect(own[0].quoteUrl).toContain('CODE=06');
    expect(parseTopic(openTopicPage(), 0).posts.every(({ editUrl }) => editUrl === null)).toBe(true);
  });

  test('is not taken from what a member wrote', () => {
    const link = '<a href="https://forum.ge/?act=Post&amp;CODE=08&amp;f=28&amp;t=5&amp;p=6">x</a>';
    const page = openTopicPage().replace(/<div class='postcolor'>/g, `$&${link}`);
    expect(parseTopic(page, 0).posts.every(({ editUrl }) => editUrl === null)).toBe(true);
  });
});

describe('the form', () => {
  const DEFAULTS = [
    ['bbmode', 'normal'],
    ['geo', 'on'],
    ['enableemo', 'yes'],
    ['enablesig', 'yes'],
  ];
  const KEY = ['auth_key', '0'.repeat(32)];

  test('for a reply', () => {
    const form = parsePostingForm(replyFormPage());
    expect(form).toMatchObject({
      action: 'https://forum.ge/?',
      subject: 'სატესტო თემა',
      submit: ['submit', 'გამოხმაურების დამატება'],
      preview: ['preview', 'გადათვალიერება'],
      message: { name: 'Post', value: '', maxLength: null },
      quote: null,
      title: null,
      description: null,
    });
    expect(form?.fields).toEqual([
      ['st', '0'],
      ['act', 'Post'],
      ['s', ''],
      ['f', '28'],
      KEY,
      ['MAX_FILE_SIZE', '1024000'],
      ['CODE', '03'],
      ['t', '900000488'],
      ...DEFAULTS,
      ['iconid', '0'],
    ]);
  });

  test('for a quote has the quoted post in a field of its own', () => {
    const form = parsePostingForm(quoteFormPage());
    expect(form?.message.value).toBe('');
    expect(form?.quote).toEqual({
      name: 'QPost',
      value: 'მოკლე ტექსტი :)\n\n[URL=https://example.com/link-1]ბმული & სხვა[/URL]',
      maxLength: null,
    });
    expect(form?.fields).toEqual(
      expect.arrayContaining([
        ['CODE', '07'],
        ['p', '990000150'],
        ['QAuthor', '9000763'],
        ['QAuthorN', 'user763'],
        ['QDate', '1770000000'],
      ]),
    );
  });

  test('for a change has the text as it was written', () => {
    const form = parsePostingForm(editFormPage());
    expect(form).toMatchObject({
      subject: 'სატესტო თემა',
      submit: ['submit', 'Submit Modified Post'],
      message: {
        name: 'Post',
        value: '[B]ჩემი[/B] პოსტი & ბმული: [URL=https://example.com/link-1]აქ[/URL]\nმეორე ხაზი :)',
      },
      attachment: { name: 'FILE_UPLOAD' },
      quote: null,
      title: null,
      subscribe: null,
    });
    expect(form?.fields).toEqual(
      expect.arrayContaining([
        ['CODE', '09'],
        ['p', String(OWN_POST_ID)],
      ]),
    );
  });

  test('for a new topic', () => {
    const form = parsePostingForm(newTopicFormPage());
    expect(form).toMatchObject({
      subject: 'Games',
      submit: ['submit', 'Post New Topic'],
      title: { name: 'TopicTitle', value: '', maxLength: 50 },
      description: { name: 'TopicDesc', value: '', maxLength: 50 },
    });
    expect(form?.fields).toEqual(expect.arrayContaining([['CODE', '01']]));
    expect(form?.fields.map(([name]) => name)).not.toContain('t');
  });

  test.each([
    ['reply', replyFormPage],
    ['quote', quoteFormPage],
    ['new topic', newTopicFormPage],
  ])('for a %s says whether it takes a file, and how large a one', (_, page) => {
    const attachment = { name: 'FILE_UPLOAD', maxBytes: 1024000 };
    expect(parsePostingForm(page())?.attachment).toEqual(attachment);
    expect(parsePostingForm(withoutFileField(page()))).toMatchObject({ attachment: null });
    const unlimited = page().replace(/<input[^>]*MAX_FILE_SIZE[^>]*>/, '');
    expect(parsePostingForm(unlimited)).toMatchObject({ attachment: null });
  });

  test.each([
    ['reply', replyFormPage],
    ['quote', quoteFormPage],
    ['new topic', newTopicFormPage],
  ])('for a %s has the box that subscribes, apart from the other fields', (_, page) => {
    const field = ['enabletrack', '1'];
    const names = (html: string) => parsePostingForm(html)?.fields.map(([name]) => name);
    expect(parsePostingForm(page())?.subscribe).toEqual({ field, checked: false });
    const ticked = page().replace("name='enabletrack'", "name='enabletrack' checked");
    expect(parsePostingForm(ticked)?.subscribe).toEqual({ field, checked: true });
    expect(names(ticked)).toEqual(names(page()));
    expect(parsePostingForm(withoutSubscribeBox(page()))).toMatchObject({ subscribe: null });
  });

  test('lists its buttons and emoticons', () => {
    const form = parsePostingForm(replyFormPage());
    expect(form?.tags).toEqual(
      expect.arrayContaining(['B', 'I', 'U', 'QUOTE', 'CODE', 'LIST', 'URL', 'IMAGE', 'YOUTUBE']),
    );
    // Commented out on the page.
    expect(form?.tags).not.toContain('HTML');
    expect(form?.emoticons).toHaveLength(16);
    expect(form?.emoticons[1]).toEqual({
      code: ':yes:',
      url: 'https://forum.ge/html/emoticons/yes.gif',
    });
  });

  test('says where all emoticons are', () => {
    expect(parsePostingForm(replyFormPage())?.emoticonsUrl).toBe(
      'index.php?act=legends&CODE=emoticons&s=',
    );
  });

  test('is not on other pages', () => {
    expect(parsePostingForm(sentPage())).toBeNull();
    expect(parsePostingForm(closedTopicError())).toBeNull();
    expect(parsePostingForm(openTopicPage())).toBeNull();
  });
});

describe('the list of emoticons', () => {
  test('has all of them, with the codes as the page shows them', () => {
    const emoticons = parseEmoticons(emoticonsPage());
    expect(emoticons).toHaveLength(76);
    expect(emoticons.slice(0, 3)).toEqual([
      { code: ':bis:', url: 'https://forum.ge/html/emoticons/bis.gif' },
      { code: ':aba:', url: 'https://forum.ge/html/emoticons/aba.gif' },
      { code: ';)', url: 'https://forum.ge/html/emoticons/wink.gif' },
    ]);
    const all = emoticons.map(({ code }) => code);
    const some = parsePostingForm(replyFormPage())?.emoticons.map(({ code }) => code) ?? [];
    expect(some.filter((code) => !all.includes(code))).toEqual([]);
  });

  test('has each code once, and none without an image', () => {
    const row = (code: string, image: string) => `<tr><td>${code}</td><td>${image}</td></tr>`;
    const image = (name: string) => `<a><img src='https://forum.ge/html/emoticons/${name}.gif'></a>`;
    const rows = [
      row('&gt;:(', image('a')),
      row('B)', image('b')),
      row('&gt;:(', image('c')),
      row('8)', image('b')),
      row(':none:', ''),
    ];
    const emoticons = parseEmoticons(`<table>${rows.join('')}</table>`);
    expect(emoticons.map(({ code, url }) => [code, url.slice(-5)])).toEqual([
      ['>:(', 'a.gif'],
      ['B)', 'b.gif'],
      ['8)', 'b.gif'],
    ]);
  });
});

describe('answers', () => {
  test('a preview is read as a post would be', () => {
    expect(parsePreview(previewPage())).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'სატესტო', marks: { bold: true } },
          { type: 'text', text: ' პოსტი' },
        ],
      },
      expect.objectContaining({ type: 'embed', provider: 'youtube', videoId: 'aB3dE6gH9jK' }),
    ]);
    expect(parsePreview(replyFormPage())).toBeNull();
    expect(parsePostingProblem(previewPage())).toBeNull();
  });

  test('a preview with a quote, whose markup closes the divs around it, is read to its end', () => {
    const quote =
      "<!--QuoteBegin--></div><table border='0'><tr><td><b>QUOTE</b> (user1)</td></tr><tr><td id='QUOTE'><!--QuoteEBegin-->ძველი<!--QuoteEnd--></td></tr></table><div class='postcolor'><!--QuoteEEnd-->ახალი";
    const blocks = parsePreview(previewPage().replace(/<b>სატესტო<\/b>.*<\/iframe>/, quote));
    expect(blocks?.map(({ type }) => type)).toEqual(['quote', 'paragraph']);
    expect(JSON.stringify(blocks)).toContain('ახალი');
  });

  test('the page after a post leads to it', () => {
    expect(parseRefreshTarget(sentPage())).toBe(
      'https://forum.ge/?showtopic=900000488&st=15&#entry990000158',
    );
  });

  test('a refusal has its message', () => {
    expect(detectErrorPage(closedTopicError())?.message).toBe('Sorry, this topic has been locked');
    expect(parsePostingProblem(formAgainPage('You must enter a post'))).toBe('You must enter a post');
    expect(parsePostingProblem(replyFormPage())).toBeNull();
  });

  test('flood control tells how long to wait', () => {
    expect(parseFlood('Flood control is enabled, please wait 30 seconds')).toEqual({ seconds: 30 });
    expect(parseFlood('Flood control is enabled')).toEqual({ seconds: null });
    expect(parseFlood('Sorry, this topic has been locked')).toBeNull();
  });
});
