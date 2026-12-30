import { MEMBER } from '@/lib/testing/forumAccount';
import { TOPIC_ID } from '@/lib/testing/moderationSite';
import {
  closedTopicError,
  EDIT_LINK,
  editedPage,
  editFormPage,
  EMOTICONS_LINK,
  floodPage,
  formAgainPage,
  installPostingSite,
  newTopicFormPage,
  NEW_POST_ID,
  NEW_TOPIC_LINK,
  openTopicPage,
  OWN_POST_ID,
  OWN_TOPIC_ID,
  QUOTE_LINK,
  quoteFormPage,
  replyFormPage,
  REPLY_LINK,
  SEND_URL,
  withoutFileField,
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
const realFormData = globalThis.FormData;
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
const editing = (draft: Partial<Draft> = {}) =>
  posting({ link: EDIT_LINK, form: formOf(editFormPage()) }, draft);
const field = (name: string, request = 0) =>
  site.fields()[request].filter(([key]) => key === name).map(([, value]) => value);

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installPostingSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  globalThis.FormData = realFormData;
});

describe('postingTarget', () => {
  test('knows the four forms', () => {
    expect(postingTarget(REPLY_LINK)).toMatchObject({ kind: 'reply', forumId: 28, topicId: TOPIC_ID });
    expect(postingTarget(QUOTE_LINK)).toMatchObject({ kind: 'quote', postId: 990000150 });
    expect(postingTarget(NEW_TOPIC_LINK)).toMatchObject({ kind: 'newTopic', forumId: 28 });
    const edit = { kind: 'edit', forumId: 28, topicId: OWN_TOPIC_ID, postId: OWN_POST_ID };
    expect(postingTarget(EDIT_LINK)).toEqual({ url: EDIT_LINK, ...edit });
    expect(postingTarget(EDIT_LINK.replace(/&st=.*/, ''))).toMatchObject(edit);
    expect(postingTarget('https://forum.ge/?s=0123abcd&act=Post&CODE=00&f=28')?.kind).toBe('newTopic');
  });

  test.each([
    'https://example.com/?act=Post&CODE=02&f=28&t=5',
    'http://forum.ge/?act=Post&CODE=02&f=28&t=5',
    'https://forum.ge/?act=Post&CODE=03&f=28&t=5',
    'https://forum.ge/?act=Post&CODE=08&f=28&t=5',
    'https://forum.ge/?act=Post&CODE=08&f=28&t=5&st=0',
    'https://forum.ge/?act=Post&CODE=08&f=28&t=5&p=6&st=0&delete=1',
    'https://forum.ge/?act=Post&CODE=09&f=28&t=5&p=6&st=0',
    'https://example.com/?act=Post&CODE=08&f=28&t=5&p=6&st=0',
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
    await expect(fetchPostingForm('https://forum.ge/?act=Post&CODE=09&f=1&t=2&p=3')).rejects.toThrow();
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

  test.each([
    ['another post', [String(OWN_POST_ID), '990000147']],
    ['another topic', ["name='t' value='900000471'", "name='t' value='5'"]],
    ['a reply', ["value='09'", "value='03'"]],
  ])('for a change is refused when it is for %s', async (_, [from, to]) => {
    site.forms[EDIT_LINK] = editFormPage().replace(from, to);
    await expect(fetchPostingForm(EDIT_LINK)).rejects.toMatchObject({ kind: 'parse' });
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

  test('a change has every field of its form, the new text and the button', async () => {
    const file = { name: 'a.txt', type: 'text/plain', bytes: new Uint8Array([1]) };
    await sendPost(editing());
    await sendPost({ ...editing(), file });
    await fetchPreview(editing());
    const fields = [
      ['st', '2865'],
      ['act', 'Post'],
      ['s', ''],
      ['f', '28'],
      ['auth_key', '0'.repeat(32)],
      ['MAX_FILE_SIZE', '1024000'],
      ['CODE', '09'],
      ['t', String(OWN_TOPIC_ID)],
      ['p', String(OWN_POST_ID)],
      ['st', '2865'],
      ['bbmode', 'normal'],
      ['geo', 'on'],
      ['enableemo', 'yes'],
      ['enablesig', 'yes'],
      ['iconid', '0'],
      ['Post', 'გამარჯობა'],
    ];
    const submit = ['submit', 'Submit Modified Post'];
    const preview = ['preview', 'გადათვალიერება'];
    expect(site.fields()).toEqual([
      [...fields, submit],
      [...fields, submit],
      [...fields, preview],
    ]);
    expect(site.sent()[1].multipart?.file).toMatchObject({ field: 'FILE_UPLOAD', name: 'a.txt' });
  });

  test('subscribes only when asked, and never with a preview', async () => {
    const file = { name: 'a.txt', type: 'text/plain', bytes: new Uint8Array([1]) };
    await sendPost(posting());
    await sendPost(posting({ subscribe: true }));
    await sendPost(posting({ subscribe: true, file }));
    await sendPost(posting({ file }));
    await fetchPreview(posting({ subscribe: true }));
    const sent = site.fields().map((_, request) => field('enabletrack', request));
    expect(sent).toEqual([[], ['1'], ['1'], [], []]);
    const others = site.fields()[1].filter(([name]) => name !== 'enabletrack');
    expect(others).toEqual(site.fields()[0]);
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

describe('with a file', () => {
  const file = { name: 'photo.png', type: 'image/png', bytes: new Uint8Array([0, 13, 10, 13, 10, 255]) };
  const withFile = () => posting({ file }, { text: 'ერთი & ორი\nსამი' });

  test('a post has the same fields, and the file', async () => {
    await sendPost({ ...withFile(), file: null });
    await sendPost(withFile());
    const [plain, multipart] = site.sent();
    expect(plain.multipart).toBeUndefined();
    expect(multipart).toMatchObject({ url: SEND_URL, method: 'POST', redirect: 'manual' });
    expect(multipart.multipart?.file).toEqual({
      field: 'FILE_UPLOAD',
      name: 'photo.png',
      type: 'image/png',
      bytes: [...file.bytes],
    });
    expect(site.fields()[1]).toEqual(site.fields()[0]);
  });

  test('the request carries the identity, and leaves its type to fetch', async () => {
    await browserSession.set('Test Browser');
    await sendPost(withFile());
    const headers = site.sent()[0].multipart?.headers;
    expect(headers).toMatchObject({ 'User-Agent': 'Test Browser', 'Accept-Language': 'ka,en;q=0.8' });
    expect(Object.keys(headers ?? {}).join().toLowerCase()).not.toContain('content-type');
  });

  test('its name reaches the forum without percent signs', async () => {
    await sendPost(posting({ file: { ...file, name: 'ჩემი ფოტო 1.PNG' } }));
    expect(site.sent()[0].multipart?.file.name).toBe('1.png');
  });

  test('a preview is sent without it', async () => {
    await expect(fetchPreview(withFile())).resolves.toMatchObject({ kind: 'preview' });
    expect(site.sent()[0].multipart).toBeUndefined();
    expect(field('Post')).toEqual(['ერთი & ორი\r\nსამი']);
  });

  test('the answers mean the same', async () => {
    await expect(sendPost(withFile())).resolves.toMatchObject({ kind: 'posted', topicId: TOPIC_ID });
    site.answer = closedTopicError();
    await expect(sendPost(withFile())).resolves.toMatchObject({ kind: 'refused' });
    site.challenge = () => true;
    await expect(sendPost(withFile())).resolves.toMatchObject({ kind: 'blocked' });
  });

  test('nothing is sent when the form takes none', async () => {
    const form = formOf(withoutFileField(replyFormPage()));
    await expect(sendPost({ ...withFile(), form })).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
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
    ['to another post', () => ({ ...editing(), link: EDIT_LINK.replace(/&p=\d+/, '&p=5') })],
    ['as a reply instead of a change', () => ({ ...editing(), form: formOf(replyFormPage()) })],
    ['without a text for a change', () => editing({ text: ' ' })],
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

  test('a change leads to the post that was changed, whether or not the answer names it', async () => {
    const changed = { kind: 'posted', topicId: OWN_TOPIC_ID, offset: 2865, postId: OWN_POST_ID };
    site.answer = editedPage();
    await expect(sendPost(editing())).resolves.toEqual(changed);
    site.answer = redirect(`https://forum.ge/?act=ST&f=28&t=${OWN_TOPIC_ID}&st=2865`);
    await expect(sendPost(editing())).resolves.toEqual(changed);
    site.answer = refresh(topicLink(TOPIC_ID));
    await expect(sendPost(editing())).resolves.toEqual({ kind: 'unsure' });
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
