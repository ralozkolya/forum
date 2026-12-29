import { MEMBER } from '@/lib/testing/forumAccount';
import { TOPIC_ID } from '@/lib/testing/moderationSite';
import {
  closedTopicError,
  EMOTICONS_LINK,
  floodPage,
  formAgainPage,
  installPostingSite,
  newTopicFormPage,
  NEW_POST_ID,
  NEW_TOPIC_LINK,
  openTopicPage,
  QUOTE_LINK,
  quoteFormPage,
  replyFormPage,
  REPLY_LINK,
  SEND_URL,
} from '@/lib/testing/postingSite';
import type { PostingForm } from '@/models/types';
import { parsePostingForm } from '@/parsers/posting';

import { postingTarget } from '../actionUrl';
import { memberSession } from '../memberSession';
import {
  fetchEmoticons,
  fetchPostingForm,
  fetchPreview,
  sendPost,
  type Draft,
  type Posting,
} from '../posting';
import { browserSession } from '../session';

const realFetch = globalThis.fetch;
let site: ReturnType<typeof installPostingSite>;

const formOf = (page: string) => parsePostingForm(page) as PostingForm;
const posting = (overrides: Partial<Posting> = {}, draft: Partial<Draft> = {}): Posting => ({
  link: REPLY_LINK,
  form: formOf(replyFormPage()),
  draft: { title: '', description: '', quote: null, text: 'გამარჯობა', ...draft },
  ...overrides,
});
const quoting = (draft: Partial<Draft> = {}) =>
  posting({ link: QUOTE_LINK, form: formOf(quoteFormPage()) }, draft);
const newTopic = (draft: Partial<Draft> = {}) =>
  posting({ link: NEW_TOPIC_LINK, form: formOf(newTopicFormPage()) }, { title: 'სათაური', ...draft });
const field = (name: string, request = 0) =>
  site.fields()[request].filter(([key]) => key === name).map(([, value]) => value);

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installPostingSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('postingTarget', () => {
  test('knows the three forms', () => {
    expect(postingTarget(REPLY_LINK)).toMatchObject({ kind: 'reply', forumId: 28, topicId: TOPIC_ID });
    expect(postingTarget(QUOTE_LINK)).toMatchObject({ kind: 'quote', postId: 990000150 });
    expect(postingTarget(NEW_TOPIC_LINK)).toMatchObject({ kind: 'newTopic', forumId: 28 });
    expect(postingTarget('https://forum.ge/?s=0123abcd&act=Post&CODE=00&f=28')?.kind).toBe('newTopic');
  });

  test.each([
    'https://example.com/?act=Post&CODE=02&f=28&t=5',
    'http://forum.ge/?act=Post&CODE=02&f=28&t=5',
    'https://forum.ge/?act=Post&CODE=03&f=28&t=5',
    'https://forum.ge/?act=Post&CODE=08&f=28&t=5&p=6',
    'https://forum.ge/?act=Post&CODE=10&f=28',
    'https://forum.ge/?act=Post&CODE=02&f=28&t=5&preview=1',
    'https://forum.ge/?act=Post&CODE=02&f=28&t=5&act=Login',
    'https://forum.ge/?act=Post&CODE=02&f=28',
    'https://forum.ge/?act=Msg&CODE=02&f=28&t=5',
    '',
  ])('refuses %s', (link) => expect(postingTarget(link)).toBeNull());
});

describe('the form', () => {
  test('is requested once from the link', async () => {
    await expect(fetchPostingForm(REPLY_LINK)).resolves.toMatchObject({ subject: 'სატესტო თემა' });
    expect(site.log()).toEqual([`GET ${REPLY_LINK}`]);
  });

  test('is not requested from any other address', async () => {
    await expect(fetchPostingForm('https://forum.ge/?act=Post&CODE=08&f=1&t=2&p=3')).rejects.toThrow();
    expect(site.requests).toEqual([]);
  });

  test('of a closed topic fails with what the forum says', async () => {
    site.forms[QUOTE_LINK] = closedTopicError();
    await expect(fetchPostingForm(QUOTE_LINK)).rejects.toMatchObject({
      kind: 'site_message',
      message: 'Sorry, this topic has been locked',
    });
  });

  test('is refused when it is for something else', async () => {
    site.forms[REPLY_LINK] = quoteFormPage();
    await expect(fetchPostingForm(REPLY_LINK)).rejects.toMatchObject({ kind: 'parse' });
  });

  test('does not send the browser check to its own address', async () => {
    site.challenge = () => true;
    await expect(fetchPostingForm(REPLY_LINK)).rejects.toMatchObject({ kind: 'blocked', url: null });
  });
});

describe('the emoticons', () => {
  test('come from the page that the form names', async () => {
    const { emoticonsUrl } = formOf(replyFormPage());
    await expect(fetchEmoticons(emoticonsUrl)).resolves.toHaveLength(76);
    expect(site.log()).toEqual([`GET ${EMOTICONS_LINK}`]);
  });

  test.each([null, 'https://example.com/?act=legends&CODE=emoticons', 'index.php?act=Login&CODE=03'])(
    'come from the known page when the form names %s',
    async (link) => {
      await fetchEmoticons(link).catch(() => {});
      expect(site.log()).toEqual(['GET https://forum.ge/index.php?act=legends&CODE=emoticons']);
    },
  );

  test('are not read from another page', async () => {
    site.emoticons = replyFormPage().replace(/<img[^>]*>/g, '');
    await expect(fetchEmoticons(EMOTICONS_LINK)).rejects.toMatchObject({ kind: 'parse' });
  });
});

describe('what is sent', () => {
  test('a reply has every field of the form, the text and the button', async () => {
    await sendPost(posting({}, { text: 'ერთი & ორი\nსამი' }));
    expect(site.sent()).toEqual([
      { url: SEND_URL, method: 'POST', body: expect.any(String), redirect: 'manual' },
    ]);
    expect(site.fields()[0]).toEqual([
      ['st', '0'],
      ['act', 'Post'],
      ['s', ''],
      ['f', '28'],
      ['auth_key', '0'.repeat(32)],
      ['MAX_FILE_SIZE', '1024000'],
      ['CODE', '03'],
      ['t', String(TOPIC_ID)],
      ['bbmode', 'normal'],
      ['geo', 'on'],
      ['enableemo', 'yes'],
      ['enablesig', 'yes'],
      ['iconid', '0'],
      ['Post', 'ერთი & ორი\r\nსამი'],
      ['submit', 'გამოხმაურების დამატება'],
    ]);
  });

  test('is percent-encoded UTF-8', async () => {
    await sendPost(posting({}, { text: 'აბ გ+' }));
    expect(site.sent()[0].body).toContain('&Post=%E1%83%90%E1%83%91+%E1%83%92%2B&');
  });

  test('half of a character pair does not stop it', async () => {
    await expect(sendPost(posting({}, { text: 'ა\ud83d' }))).resolves.toMatchObject({ kind: 'posted' });
    expect(field('Post')).toEqual(['ა\ufffd']);
  });

  test('a quote is sent as the member left it, next to the text', async () => {
    await sendPost(quoting());
    await sendPost(quoting({ quote: 'მოკლე' }));
    expect(field('QPost', 0)[0]).toMatch(/^მოკლე ტექსტი :\)\r\n/);
    expect(field('QPost', 1)).toEqual(['მოკლე']);
    expect(field('QAuthorN', 1)).toEqual(['user763']);
    expect(field('Post', 1)).toEqual(['გამარჯობა']);
  });

  test('a new topic has its title and description', async () => {
    await sendPost(newTopic({ title: ' სათაური ', description: 'აღწერა' }));
    expect(field('CODE')).toEqual(['01']);
    expect(field('TopicTitle')).toEqual(['სათაური']);
    expect(field('TopicDesc')).toEqual(['აღწერა']);
    expect(field('t')).toEqual([]);
  });

  test('only the pressed button is ever in it, whatever the form had', async () => {
    const form = formOf(replyFormPage());
    const spoiled = {
      ...form,
      fields: [...form.fields, ['preview', '1'], ['submit', '1']] as PostingForm['fields'],
    };
    await sendPost(posting({ form: spoiled }));
    await fetchPreview(posting({ form: spoiled }));
    expect([field('submit', 0), field('preview', 0)]).toEqual([['გამოხმაურების დამატება'], []]);
    expect([field('submit', 1), field('preview', 1)]).toEqual([[], ['გადათვალიერება']]);
  });
});

describe('nothing is sent', () => {
  const withForm = (changes: Partial<PostingForm>) =>
    posting({ form: { ...formOf(replyFormPage()), ...changes } });
  const withField = (name: string, value: string) =>
    withForm({
      fields: formOf(replyFormPage()).fields.map(([key, old]) => [key, key === name ? value : old]),
    });

  test.each([
    ['to another site', () => withForm({ action: 'https://example.com/?' })],
    ['without encryption', () => withForm({ action: 'http://forum.ge/?' })],
    ['for another action', () => withField('act', 'Msg')],
    ['for another step', () => withField('CODE', '09')],
    ['to another topic', () => withField('t', '5')],
    ['to another forum', () => withField('f', '5')],
    ['without a text', () => posting({}, { text: ' \n ' })],
    ['without a title', () => newTopic({ title: ' ' })],
    ['for a link that is not to a form', () => posting({ link: 'https://forum.ge/?act=Post&CODE=03' })],
  ])('%s', async (_, build) => {
    await expect(sendPost(build())).resolves.toEqual({ kind: 'failed' });
    await expect(fetchPreview(build())).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test('for a guest', async () => {
    await memberSession.transition(() => memberSession.set(null));
    await expect(sendPost(posting())).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test('as a preview when the form has no button for it', async () => {
    await expect(fetchPreview(withForm({ preview: null }))).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });
});

describe('the outcome', () => {
  const redirect = (location: string) => ({ status: 302, headers: { location }, html: '' });
  const refresh = (url: string) => `<meta http-equiv='refresh' content='4; url=${url}'>`;
  const topicLink = (id: number) => `https://forum.ge/?showtopic=${id}&st=30&#entry${NEW_POST_ID}`;

  test('the page that leads to the post means it was added', async () => {
    await expect(sendPost(posting())).resolves.toEqual({
      kind: 'posted',
      topicId: TOPIC_ID,
      offset: 15,
      postId: NEW_POST_ID,
    });
    expect(site.requests).toHaveLength(1);
  });

  // Never seen from the forum, but usual for this software.
  test('so does a redirect, which is not followed', async () => {
    site.answer = redirect(topicLink(TOPIC_ID));
    await expect(sendPost(posting())).resolves.toMatchObject({ kind: 'posted', offset: 30 });
    site.answer = redirect(`https://forum.ge/index.php?act=ST&f=28&t=${TOPIC_ID}`);
    await expect(sendPost(posting())).resolves.toMatchObject({ offset: null, postId: null });
    expect(site.requests).toHaveLength(2);
  });

  test('a new topic is wherever the forum says', async () => {
    site.answer = refresh('https://forum.ge/?showtopic=900000999');
    await expect(sendPost(newTopic())).resolves.toMatchObject({ kind: 'posted', topicId: 900000999 });
  });

  test.each([
    ['leads to another topic', refresh(topicLink(5))],
    ['leads to a forum', refresh('https://forum.ge/?showforum=28')],
    ['leads to another site', refresh(`https://example.com/?showtopic=${TOPIC_ID}`)],
    ['redirects elsewhere', redirect('https://forum.ge/?act=Login&CODE=00')],
    ['shows the topic', openTopicPage()],
    ['says nothing known', '<html><title>?</title></html>'],
    ['is a server error', { status: 502, html: 'Bad gateway' }],
    ['never comes', new Error('Network request failed')],
  ])('an answer that %s leaves it open', async (_, answer) => {
    site.answer = answer;
    await expect(sendPost(posting())).resolves.toEqual({ kind: 'unsure' });
    expect(site.requests).toHaveLength(1);
  });

  test.each([
    ['closed topic', closedTopicError(), { kind: 'refused', message: 'Sorry, this topic has been locked' }],
    ['form with a reason', formAgainPage('You must enter a post'), { kind: 'refused', message: 'You must enter a post' }],
    ['form without one', replyFormPage(), { kind: 'refused', message: null }],
    ['flood control', floodPage(), { kind: 'flood', seconds: 30 }],
  ])('%s means it was refused', async (_, answer, result) => {
    site.answer = answer;
    await expect(sendPost(posting())).resolves.toEqual(result);
    expect(site.requests).toHaveLength(1);
  });

  test('a browser check stops it, and it is not sent again', async () => {
    site.challenge = () => true;
    await expect(sendPost(posting())).resolves.toEqual({
      kind: 'blocked',
      url: 'https://forum.ge/',
      afterVerification: false,
    });
    expect(site.requests).toHaveLength(1);
  });

  test('a preview is the forum’s rendering, or fails', async () => {
    await expect(fetchPreview(posting())).resolves.toMatchObject({
      kind: 'preview',
      body: [{ type: 'paragraph' }, { type: 'embed', provider: 'youtube' }],
    });
    site.preview = floodPage();
    await expect(fetchPreview(posting())).resolves.toEqual({ kind: 'flood', seconds: 30 });
    site.preview = new Error('Network request failed');
    await expect(fetchPreview(posting())).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toHaveLength(3);
  });
});

test('only one form is on its way at a time', async () => {
  const results = await Promise.all([
    sendPost(posting()),
    sendPost(posting()),
    fetchPreview(posting()),
    sendPost(newTopic()),
  ]);
  expect(results.map(({ kind }) => kind)).toEqual(['posted', 'failed', 'failed', 'failed']);
  expect(site.sent()).toHaveLength(1);
});
