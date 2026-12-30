import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import ComposeScreen from '@/app/compose';
import { SubscriptionsPreload } from '@/components/SubscriptionsPreload';
import ForumScreen from '@/app/forum/[id]';
import TopicScreen from '@/app/topic/[id]';
import { clearDrafts } from '@/lib/drafts';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { MEMBER } from '@/lib/testing/forumAccount';
import { renderAllRows } from '@/lib/testing/list';
import { deviceFiles } from '@/lib/testing/mockFiles';
import { pressMenuButton } from '@/lib/testing/menu';
import { pressBack, setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { TOPIC_ID } from '@/lib/testing/moderationSite';
import { BROWSER_USER_AGENT } from '@/lib/testing/mockWebView';
import {
  closedTopicError,
  closedTopicPage,
  EDIT_LINK,
  editedPage,
  EMOTICONS_LINK,
  floodPage,
  formAgainPage,
  FORUM_ID,
  installPostingSite,
  NEW_POST_ID,
  NEW_TOPIC_LINK,
  OWN_POST_ID,
  OWN_TOPIC_ID,
  ownPostPage,
  QUOTE_LINK,
  REPLY_LINK,
  replyFormPage,
  sentPage,
  withoutFileField,
  withoutSubscribeBox,
} from '@/lib/testing/postingSite';
import { renderWithProviders } from '@/lib/testing/render';
import {
  installSubscriptionsSite,
  subscriptionsPage,
  UNREAD_TOPIC,
} from '@/lib/testing/subscriptionsSite';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock(
  'expo-document-picker',
  () => jest.requireActual('@/lib/testing/mockFiles').mockDocumentPicker,
);
jest.mock('expo-file-system', () => jest.requireActual('@/lib/testing/mockFiles').mockFileSystem);
jest.mock(
  'expo-image-manipulator',
  () => jest.requireActual('@/lib/testing/mockFiles').mockImageManipulator,
);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const FAILED = 'The post could not be sent. Your text is kept. Try again.';
const UNSURE = 'The forum did not confirm the post. Check the topic before you send it again.';
const DISCARD_TITLE = 'Delete what you have written?';

const realFetch = globalThis.fetch;
const realFormData = globalThis.FormData;
let site: ReturnType<typeof installPostingSite>;

const button = (name: string) => screen.getByRole('button', { name });
const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));
const back = () => act(async () => pressBack());

function hold() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

beforeEach(async () => {
  jest.clearAllMocks();
  deviceFiles.reset();
  clearDrafts();
  await browserSession.clear();
  await signIn(MEMBER);
  snackbarMessage.set(null);
  setScreenFocused(true);
  site = installPostingSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
  globalThis.FormData = realFormData;
});

describe('entry points', () => {
  // A menu counts as hidden while it is measured.
  const hidden = { includeHiddenElements: true };
  const isOffered = (name: string) => screen.queryByRole('button', { name }) !== null;

  async function openTopic() {
    setRouteParams({ id: String(TOPIC_ID) });
    await renderWithProviders(<TopicScreen />, { staleTime: 60_000 });
    await screen.findByTestId('post-list');
    await renderAllRows('post-list');
  }
  async function openForum() {
    setRouteParams({ id: String(FORUM_ID) });
    await renderWithProviders(<ForumScreen />);
    await screen.findByTestId('topic-list');
  }
  const quoteItem = () =>
    screen.queryAllByTestId('menu-item-title', hidden).find(({ props }) => props.children === 'Quote');
  async function isQuoteOffered() {
    await pressMenuButton('Actions for post 2');
    await screen.findByText('Share', hidden);
    return quoteItem() !== undefined;
  }

  test('a topic offers to reply', async () => {
    await openTopic();
    await fireEvent.press(button('Reply'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/compose', params: { link: REPLY_LINK } });
    await act(() => signIn(null));
    expect(isOffered('Reply')).toBe(false);
  });

  test('holding the reply button names it without opening the form', async () => {
    await openTopic();
    expect(screen.queryByText('Reply')).toBeNull();
    await fireEvent(button('Reply'), 'longPress');
    expect(screen.getByText('Reply')).toBeOnTheScreen();
    await fireEvent(button('Reply'), 'pressOut');
    expect(router.push).not.toHaveBeenCalled();
  });

  test('a post offers to be quoted', async () => {
    await openTopic();
    expect(await isQuoteOffered()).toBe(true);
    await fireEvent.press(screen.getAllByTestId('menu-item-title', hidden)[0]);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/compose', params: { link: QUOTE_LINK } });
  });

  async function offersOf(postNumber: number) {
    await pressMenuButton(`Actions for post ${postNumber}`);
    await screen.findByText('Share', hidden);
    return screen.getAllByTestId('menu-item-title', hidden).map(({ props }) => props.children);
  }

  test('an own post offers to be changed, before anything else', async () => {
    site.topic = ownPostPage();
    await openTopic();
    expect((await offersOf(6)).slice(0, 2)).toEqual(['Edit', 'Quote']);
    await fireEvent.press(screen.getAllByTestId('menu-item-title', hidden)[0]);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/compose', params: { link: EDIT_LINK } });
  });

  test('a post without the link does not', async () => {
    site.topic = ownPostPage();
    await openTopic();
    expect((await offersOf(5))[0]).toBe('Quote');
  });

  test('nor does an own post once the member has signed out', async () => {
    site.topic = ownPostPage();
    await openTopic();
    await act(() => signIn(null));
    expect(await offersOf(6)).not.toContain('Edit');
  });

  test('a forum offers a new topic', async () => {
    await openForum();
    await fireEvent.press(button('New topic'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/compose',
      params: { link: NEW_TOPIC_LINK },
    });
    await act(() => signIn(null));
    expect(isOffered('New topic')).toBe(false);
  });

  test('a closed topic offers neither', async () => {
    site.topic = closedTopicPage();
    await openTopic();
    expect(isOffered('Reply')).toBe(false);
    expect(await isQuoteOffered()).toBe(false);
  });

  test('a guest gets neither, though the links are on the page', async () => {
    await openTopic();
    await act(() => signIn(null));
    expect(await isQuoteOffered()).toBe(false);
  });

  test('looking at them requests no form', async () => {
    await openTopic();
    expect(site.log().filter((line) => line.includes('act=Post'))).toEqual([]);
  });
});

describe('compose', () => {
  const field = (name = 'text') => screen.getByTestId(`posting-${name}`);
  const write = (text: string, name?: string) => fireEvent.changeText(field(name), text);
  const select = (start: number, end = start) =>
    fireEvent(field(), 'selectionChange', { nativeEvent: { selection: { start, end } } });
  const value = (name?: string) => field(name).props.value;
  const sent = (name: string) =>
    site.fields().map((fields) => fields.find(([key]) => key === name)?.[1]);

  async function open(link = REPLY_LINK) {
    setRouteParams({ link });
    const view = await renderWithProviders(<ComposeScreen />);
    await screen.findByTestId('posting-text');
    return view;
  }

  test('a reply says which topic it is for', async () => {
    await open();
    expect(screen.getByTestId('header-title')).toHaveTextContent('Reply');
    expect(screen.getByText('სატესტო თემა')).toBeOnTheScreen();
    expect(value()).toBe('');
    expect(screen.queryByTestId('posting-title')).toBeNull();
    expect(screen.queryByTestId('posting-quote')).toBeNull();
    expect(site.log()).toEqual([`GET ${REPLY_LINK}`]);
  });

  test('a quote shows the quoted post, which can be shortened', async () => {
    await open(QUOTE_LINK);
    expect(value('quote')).toMatch(/^მოკლე ტექსტი :\)/);
    await write('მოკლე', 'quote');
    await write('ვეთანხმები');
    await fireEvent.press(button('Post'));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalled());
    expect([sent('QPost'), sent('Post')]).toEqual([['მოკლე'], ['ვეთანხმები']]);
  });

  test('a new topic needs a title and a text, and opens when it is there', async () => {
    await open(NEW_TOPIC_LINK);
    expect(screen.getByTestId('header-title')).toHaveTextContent('New topic');
    expect(field('title').props.maxLength).toBe(50);
    await fireEvent.press(button('Post'));
    expect(screen.getByText('Enter a topic title.')).toBeOnTheScreen();
    await write('სათაური', 'title');
    await write('აღწერა', 'description');
    await fireEvent.press(button('Post'));
    expect(screen.getByText('Write something first.')).toBeOnTheScreen();
    expect(site.sent()).toEqual([]);

    await write('ტექსტი');
    await fireEvent.press(button('Post'));
    expect(await screen.findByText('The topic was created.')).toBeOnTheScreen();
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/topic/[id]',
      params: { id: String(TOPIC_ID), post: String(NEW_POST_ID) },
    });
    expect([sent('TopicTitle'), sent('TopicDesc')]).toEqual([['სათაური'], ['აღწერა']]);
  });

  test('the toolbar works on the selection, and then leaves the cursor to the member', async () => {
    await open();
    await write('სატესტო პოსტი');
    await select(0, 7);
    await fireEvent.press(button('Bold'));
    expect(value()).toBe('[B]სატესტო[/B] პოსტი');
    expect(field().props.selection).toEqual({ start: 3, end: 10 });
    await select(3, 10);
    expect(field().props.selection).toBeUndefined();

    await select(20);
    await fireEvent.press(button('List'));
    expect(value()).toBe('[B]სატესტო[/B] პოსტი[LIST]\n[*]\n[/LIST]\n');
    await write(`${value()}!`);
    expect(field().props.selection).toBeUndefined();
  });

  test('asks for an address and inserts a link', async () => {
    await open();
    await write('აქ');
    await select(0, 2);
    await fireEvent.press(button('Link'));
    expect(button('Insert')).toBeDisabled();
    await write('example.com/a', 'address');
    await fireEvent.press(button('Insert'));
    expect(value()).toBe('[URL=https://example.com/a]აქ[/URL]');
    expect(screen.queryByTestId('posting-address')).toBeNull();
  });

  test.each([
    [
      'Facebook video',
      'https://www.facebook.com/xxxx/videos/xxxx',
      ' https://fb.watch/a1/ ',
      '[FBV2]https://fb.watch/a1/[/FBV2]',
    ],
    [
      'Tweet',
      'https://twitter.com/name/status/123456789',
      'x.com/some_name/status/123?s=20',
      '[twitter]https://twitter.com/some_name/status/123[/twitter]',
    ],
    [
      'TikTok video',
      'https://www.tiktok.com/@XXX/video/123456789',
      'https://vm.tiktok.com/a1/',
      '[tiktok]https://vm.tiktok.com/a1/[/tiktok]',
    ],
  ])('%s: shows an example address and inserts the tag', async (name, example, typed, tag) => {
    await open();
    await write('ნახეთ ეს');
    await select(6);
    await fireEvent.press(button(name));
    expect(screen.getByText(`For example: ${example}`)).toBeOnTheScreen();
    await write('javascript:alert(1)', 'address');
    expect(button('Insert')).toBeDisabled();
    await write(typed, 'address');
    await fireEvent.press(button('Insert'));
    expect(value()).toBe(`ნახეთ ${tag}ეს`);
    expect(field().props.selection).toEqual({ start: 6 + tag.length, end: 6 + tag.length });
    await fireEvent.press(button('YouTube'));
    expect(screen.queryByText(/^For example/)).toBeNull();
  });

  const isListed = (code: string) =>
    screen
      .getByTestId('emoticons')
      .props.data.some((emoticon: { code: string }) => emoticon.code === code);
  const emoticonRequests = () => site.log().filter((line) => line.includes('act=legends'));

  test('inserts any emoticon of the forum, whose list is requested once', async () => {
    await open();
    await write('კარგია');
    await select(6);
    expect(emoticonRequests()).toEqual([]);
    await fireEvent.press(button('Emoticons'));
    await fireEvent.press(await screen.findByRole('button', { name: ':bis:' }));
    expect(value()).toBe('კარგია :bis: ');
    expect(screen.queryByTestId('emoticons')).toBeNull();
    await fireEvent.press(button('Emoticons'));
    expect(isListed(':zombie:')).toBe(true);
    expect(emoticonRequests()).toEqual([`GET ${EMOTICONS_LINK}`]);
  });

  test('does not render all emoticons at once', async () => {
    const image = "<img src='https://forum.ge/html/emoticons/yes.gif'>";
    const row = (_: unknown, index: number) => `<tr><td>:e${index}:</td><td>${image}</td></tr>`;
    site.emoticons = `<table>${Array.from({ length: 400 }, row).join('')}</table>`;
    await open();
    await fireEvent.press(button('Emoticons'));
    expect(await screen.findByRole('button', { name: ':e0:' })).toBeOnTheScreen();
    expect(isListed(':e399:')).toBe(true);
    expect(screen.queryByRole('button', { name: ':e399:' })).toBeNull();
  });

  test('offers the form’s own emoticons when the list cannot be loaded', async () => {
    const list = site.emoticons;
    site.emoticons = new Error('Network request failed');
    await open();
    await fireEvent.press(button('Emoticons'));
    await screen.findByText('Could not reach the forum. Check your connection.');
    expect(isListed(':bis:')).toBe(false);
    await fireEvent.press(button(':yes:'));
    expect(value()).toBe(' :yes: ');
    await fireEvent.press(button('Emoticons'));
    expect(emoticonRequests()).toHaveLength(1);
    site.emoticons = list;
    await fireEvent.press(button('Retry'));
    await waitFor(() => expect(isListed(':bis:')).toBe(true));
    expect(emoticonRequests()).toHaveLength(2);
  });

  test('offers only what the forum’s form has', async () => {
    const page = site.forms[REPLY_LINK] as string;
    site.forms[REPLY_LINK] = page.replace(
      /<input[^>]*simpletag\("(?:SPOILER|FBV2|twitter|tiktok)"\)[^>]*>/gi,
      '',
    );
    await open();
    for (const name of ['Spoiler', 'Facebook video', 'Tweet', 'TikTok video']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(button('Code')).toBeEnabled();
  });

  test('is sent once, and the topic opens at the new post', async () => {
    await open();
    await write('გამარჯობა');
    const release = hold();
    const send = button('Post');
    await act(async () => {
      void fireEvent.press(send);
      void fireEvent.press(send);
    });
    expect(button('Post')).toBeDisabled();
    expect(button('Bold')).toBeDisabled();
    expect(field().props.editable).toBe(false);
    // Leaving now would hide what became of it.
    await back();
    expect(router.back).not.toHaveBeenCalled();
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
    await release();
    expect(await screen.findByText('Your post was added.')).toBeOnTheScreen();
    expect(sent('Post')).toEqual(['გამარჯობა']);
    expect(router.dismissTo).toHaveBeenCalledWith({
      pathname: '/topic/[id]',
      params: { id: String(TOPIC_ID), post: String(NEW_POST_ID) },
    });
    await back();
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
  });

  test('keeps the text and says why when the forum refuses', async () => {
    site.answer = closedTopicError();
    await open();
    await write('გამარჯობა');
    await fireEvent.press(button('Post'));
    expect(
      await screen.findByText(`${FAILED}\nSorry, this topic has been locked`),
    ).toBeOnTheScreen();
    expect(value()).toBe('გამარჯობა');
    expect(button('Post')).toBeEnabled();
    site.answer = floodPage(30);
    await fireEvent.press(button('Post'));
    expect(
      await screen.findByText('The forum limits how often you can post. Try again in 30 seconds.'),
    ).toBeOnTheScreen();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  test('does not call it a failure when it may have worked', async () => {
    site.answer = new Error('Network request failed');
    await open();
    await write('გამარჯობა');
    await fireEvent.press(button('Post'));
    expect(await screen.findByText(UNSURE)).toBeOnTheScreen();
    expect(value()).toBe('გამარჯობა');
    expect(site.sent()).toHaveLength(1);
  });

  test('is not sent again by itself after a browser check', async () => {
    await open();
    await write('გამარჯობა');
    site.challenge = ({ method }) => method === 'POST';
    await fireEvent.press(button('Post'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: 'https://forum.ge/' },
      }),
    );
    site.challenge = null;
    await act(async () => setScreenFocused(false));
    await browserSession.set(BROWSER_USER_AGENT);
    await act(async () => setScreenFocused(true));
    expect(site.sent()).toHaveLength(1);
    expect(value()).toBe('გამარჯობა');
    await fireEvent.press(button('Post'));
    expect(await screen.findByText('Your post was added.')).toBeOnTheScreen();
    expect(site.sent()).toHaveLength(2);
  });

  test('a preview shows the post without posting it, and back returns to the text', async () => {
    await open();
    await write('გამარჯობა');
    await fireEvent.press(button('Preview'));
    expect(await screen.findByTestId('posting-preview')).toBeOnTheScreen();
    expect(screen.getByTestId('header-title')).toHaveTextContent('Preview');
    expect(screen.getByText('სატესტო')).toBeOnTheScreen();
    expect([sent('preview'), sent('submit')]).toEqual([['გადათვალიერება'], [undefined]]);
    await back();
    expect(screen.queryByTestId('posting-preview')).toBeNull();
    expect(value()).toBe('გამარჯობა');
    expect(router.back).not.toHaveBeenCalled();
    expect(router.dismissTo).not.toHaveBeenCalled();
  });

  test('holding the post or the preview button names it and sends nothing', async () => {
    await open();
    await write('გამარჯობა');
    for (const name of ['Post', 'Preview']) {
      expect(screen.queryByText(name)).toBeNull();
      await fireEvent(button(name), 'longPress');
      expect(screen.getByText(name)).toBeOnTheScreen();
      await fireEvent(button(name), 'pressOut');
    }
    expect(site.sent()).toHaveLength(0);
  });

  test('a preview that fails keeps the text', async () => {
    site.preview = new Error('Network request failed');
    await open();
    await write('გამარჯობა');
    await fireEvent.press(button('Preview'));
    expect(await screen.findByText('The preview could not be loaded.')).toBeOnTheScreen();
    expect(value()).toBe('გამარჯობა');
    expect(site.sent()).toHaveLength(1);
  });

  test('asks before it deletes a text', async () => {
    await open();
    await back();
    expect(router.back).toHaveBeenCalledTimes(1);
    await write('გამარჯობა');
    await back();
    expect(screen.getByText(DISCARD_TITLE)).toBeOnTheScreen();
    await fireEvent.press(button('Keep writing'));
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
    expect(value()).toBe('გამარჯობა');
    expect(router.back).toHaveBeenCalledTimes(1);
    await back();
    await fireEvent.press(button('Delete'));
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  test('an unsent text is there again, but only where it was written', async () => {
    const first = await open();
    await write('გამარჯობა');
    await first.unmount();
    const other = await open(QUOTE_LINK);
    expect(value()).toBe('');
    await other.unmount();
    const again = await open();
    expect(value()).toBe('გამარჯობა');
    await back();
    await fireEvent.press(button('Delete'));
    await again.unmount();
    await open();
    expect(value()).toBe('');
  });

  test('a text that was posted is not kept', async () => {
    const first = await open();
    await write('გამარჯობა');
    await fireEvent.press(button('Post'));
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalled());
    await first.unmount();
    await open();
    expect(value()).toBe('');
  });

  describe('a file', () => {
    const LIMIT = 1024000;
    const TOO_LARGE = 'The file is too large. The limit is 1000 KB.';
    const UNREADABLE = 'The file could not be read.';
    const SHRUNK = 'The picture was made smaller to fit the limit.';
    const attached = () => screen.queryByTestId('attachment');
    const sentFile = () => site.sent()[0].multipart?.file;

    async function choose(name: string, mimeType: string | undefined, size: number) {
      deviceFiles.pick({ name, mimeType, bytes: new Uint8Array(size) });
      await fireEvent.press(button('Attach a file'));
    }

    test('is offered only where the form takes one', async () => {
      const first = await open();
      expect(button('Attach a file').props.accessibilityHint).toBe('One file, up to 1000 KB.');
      expect(attached()).toBeNull();
      await first.unmount();
      site.forms[REPLY_LINK] = withoutFileField(replyFormPage());
      await open();
      expect(screen.queryByRole('button', { name: 'Attach a file' })).toBeNull();
    });

    test('reads the file where it is, without a copy in the cache', async () => {
      await open();
      await choose('notes.txt', 'text/plain', 10);
      await waitFor(() => expect(attached()).not.toBeNull());
      expect(deviceFiles.picker).toHaveBeenCalledWith({ copyToCacheDirectory: false });
      expect(deviceFiles.left()).toEqual([]);
    });

    test('holding the button names it and opens no picker', async () => {
      await open();
      await fireEvent(button('Attach a file'), 'longPress', { nativeEvent: { pageX: 100 } });
      expect(screen.getByTestId('button-hint')).toHaveTextContent('Attach a file');
      expect(deviceFiles.picker).not.toHaveBeenCalled();
    });

    test('is shown, replaced and removed', async () => {
      await open();
      await choose('notes.pdf', 'application/pdf', 2048);
      expect(attached()).toHaveTextContent(/notes\.pdf.*2 KB/);
      await choose('ფოტო.png', 'image/png', LIMIT);
      expect(attached()).toHaveTextContent(/ფოტო\.png.*1000 KB/);
      expect(screen.queryByText('notes.pdf')).toBeNull();
      deviceFiles.pick(null);
      await fireEvent.press(button('Attach a file'));
      expect(attached()).toHaveTextContent(/ფოტო\.png/);
      await fireEvent.press(button('Remove the file'));
      expect(attached()).toBeNull();
      expect(deviceFiles.manipulate).not.toHaveBeenCalled();
      expect(deviceFiles.left()).toEqual([]);
    });

    test('goes with the post, and is gone then', async () => {
      await open();
      await write('გამარჯობა');
      await choose('data', undefined, 3);
      await fireEvent.press(button('Post'));
      expect(await screen.findByText('Your post was added.')).toBeOnTheScreen();
      expect(sent('Post')).toEqual(['გამარჯობა']);
      expect(sentFile()).toEqual({
        field: 'FILE_UPLOAD',
        name: 'data',
        type: 'application/octet-stream',
        bytes: [0, 0, 0],
      });
      expect(attached()).toBeNull();
      await back();
      expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
    });

    test('stays through a preview and when the forum refuses', async () => {
      site.answer = closedTopicError();
      await open();
      await write('გამარჯობა');
      await choose('notes.pdf', 'application/pdf', 3);
      await fireEvent.press(button('Preview'));
      await screen.findByTestId('posting-preview');
      await back();
      expect(sentFile()).toBeUndefined();
      await fireEvent.press(button('Post'));
      await screen.findByText(`${FAILED}\nSorry, this topic has been locked`);
      expect(attached()).toHaveTextContent(/notes\.pdf/);
      expect(value()).toBe('გამარჯობა');
      site.answer = sentPage();
      await fireEvent.press(button('Post'));
      await screen.findByText('Your post was added.');
      expect(site.sent()[2].multipart?.file.name).toBe('notes.pdf');
    });

    test('is not lost without asking, and is not kept with the text', async () => {
      const first = await open();
      await choose('notes.pdf', 'application/pdf', 3);
      await back();
      expect(screen.getByText(DISCARD_TITLE)).toBeOnTheScreen();
      await fireEvent.press(button('Keep writing'));
      expect(attached()).toBeOnTheScreen();
      await write('გამარჯობა');
      await first.unmount();
      await open();
      expect(value()).toBe('გამარჯობა');
      expect(attached()).toBeNull();
    });

    test.each([
      ['notes.pdf', 'application/pdf'],
      ['moving.gif', 'image/gif'],
    ])('%s over the limit is refused, and the last one stays', async (name, type) => {
      await open();
      await choose('small.pdf', 'application/pdf', 3);
      await choose(name, type, LIMIT + 1);
      expect(screen.getByText(TOO_LARGE)).toBeOnTheScreen();
      expect(attached()).toHaveTextContent(/small\.pdf/);
      expect(deviceFiles.manipulate).not.toHaveBeenCalled();
      expect(deviceFiles.left()).toEqual([]);
      await choose('other.pdf', 'application/pdf', 3);
      expect(screen.queryByText(TOO_LARGE)).toBeNull();
    });

    test('a picture over the limit is made smaller', async () => {
      deviceFiles.shrinksTo((longSide) => (longSide > 1600 ? LIMIT + 1 : 5000));
      await open();
      await write('გამარჯობა');
      await choose('my.photo.png', 'image/png', LIMIT + 1);
      expect(await screen.findByText(SHRUNK)).toBeOnTheScreen();
      expect(attached()).toHaveTextContent(/my\.photo\.jpg.*5 KB/);
      expect(deviceFiles.manipulate).toHaveBeenCalledTimes(3);
      expect(deviceFiles.release).toHaveBeenCalledTimes(6);
      expect(deviceFiles.left()).toEqual([]);
      await fireEvent.press(button('Post'));
      await screen.findByText('Your post was added.');
      expect(sentFile()).toMatchObject({ name: 'my.photo.jpg', type: 'image/jpeg' });
    });

    test('a picture that stays too large is refused', async () => {
      deviceFiles.shrinksTo(() => LIMIT + 1);
      await open();
      await choose('photo.webp', 'image/webp', LIMIT + 1);
      expect(await screen.findByText(TOO_LARGE)).toBeOnTheScreen();
      expect(attached()).toBeNull();
      expect(deviceFiles.left()).toEqual([]);
    });

    test('one that cannot be read is said to be so', async () => {
      await open();
      deviceFiles.picker.mockRejectedValueOnce(new Error('No such document'));
      await fireEvent.press(button('Attach a file'));
      expect(screen.getByText(UNREADABLE)).toBeOnTheScreen();
      deviceFiles.manipulate.mockImplementation(() => {
        throw new Error('Not a picture');
      });
      await choose('broken.jpg', 'image/jpeg', LIMIT + 1);
      expect(screen.getByText(UNREADABLE)).toBeOnTheScreen();
      expect(attached()).toBeNull();
    });

    test('nothing is posted while it is being chosen', async () => {
      await open();
      await write('გამარჯობა');
      let answer = (_: object) => {};
      deviceFiles.picker.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await fireEvent.press(button('Attach a file'));
      expect(button('Post')).toBeDisabled();
      await act(async () => answer({ canceled: true, assets: null }));
      expect(button('Post')).toBeEnabled();
    });
  });

  describe('subscribing', () => {
    const box = () => screen.queryByRole('switch', { name: /^Subscribe to the topic/ });
    const listWithTopic = () =>
      subscriptionsPage().replaceAll(String(UNREAD_TOPIC.id), String(TOPIC_ID));
    let subscriptions: ReturnType<typeof installSubscriptionsSite>;
    beforeEach(() => {
      subscriptions = installSubscriptionsSite(globalThis.fetch);
    });

    async function openWithList(link: string) {
      subscriptions.list = listWithTopic();
      setRouteParams({ link });
      await renderWithProviders(
        <>
          <SubscriptionsPreload />
          <ComposeScreen />
        </>,
      );
      await screen.findByTestId('posting-text');
      await waitFor(() => expect(subscriptions.lists()).toBe(1));
    }

    test('is off, asks for no list, and is nothing to lose', async () => {
      await open();
      expect(box()).not.toBeChecked();
      await fireEvent.press(box()!);
      expect(box()).toBeChecked();
      expect(subscriptions.lists()).toBe(0);
      await back();
      expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
    });

    test('starts as the forum has it', async () => {
      const page = replyFormPage().replace("name='enabletrack'", "name='enabletrack' checked");
      site.forms[REPLY_LINK] = page;
      await open();
      expect(box()).toBeChecked();
    });

    test('is not offered without the forum’s box', async () => {
      site.forms[REPLY_LINK] = withoutSubscribeBox(replyFormPage());
      await open();
      expect(box()).toBeNull();
    });

    test.each([
      ['a reply', REPLY_LINK],
      ['a quote', QUOTE_LINK],
    ])('is not offered for %s in a subscribed topic', async (_, link) => {
      await openWithList(link);
      await waitFor(() => expect(box()).toBeNull());
    });

    test('is offered for a new topic whatever is on the list', async () => {
      await openWithList(NEW_TOPIC_LINK);
      expect(box()).toBeOnTheScreen();
    });

    test('goes with the post, and then the list is loaded', async () => {
      await open();
      await write('გამარჯობა');
      await fireEvent.press(box()!);
      const release = hold();
      await fireEvent.press(button('Post'));
      expect(box()).toBeDisabled();
      expect(subscriptions.lists()).toBe(0);
      await release();
      await screen.findByText('Your post was added.');
      expect(sent('enabletrack')).toEqual(['1']);
      await waitFor(() => expect(subscriptions.lists()).toBe(1));
    });

    test.each([
      ['switched off', () => {}, false],
      ['refused', () => (site.answer = closedTopicError()), true],
      ['not confirmed', () => (site.answer = new Error('Network request failed')), true],
    ])('a post that is %s loads no list', async (_, prepare, on) => {
      prepare();
      await open();
      await write('გამარჯობა');
      if (on) await fireEvent.press(box()!);
      await fireEvent.press(button('Post'));
      await screen.findByText(/^(?:Your post was added|The post could not|The forum did not)/);
      expect(sent('enabletrack')).toEqual([on ? '1' : undefined]);
      expect(subscriptions.lists()).toBe(0);
    });
  });

  describe('a change', () => {
    const CHANGES_TITLE = 'Discard the changes?';
    const EDIT_FAILED = 'The change could not be saved. Your text is kept. Try again.';
    const ORIGINAL =
      '[B]ჩემი[/B] პოსტი & ბმული: [URL=https://example.com/link-1]აქ[/URL]\nმეორე ხაზი :)';
    beforeEach(() => {
      site.topic = ownPostPage();
      site.answer = editedPage();
    });

    test('starts from the text of the post, and has a button to save it', async () => {
      await open(EDIT_LINK);
      expect(screen.getByTestId('header-title')).toHaveTextContent('Edit post');
      expect(value()).toBe(ORIGINAL);
      expect(button('Save')).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Post' })).toBeNull();
      expect(button('Attach a file')).toBeEnabled();
      expect(screen.queryByRole('switch')).toBeNull();
      await fireEvent(button('Save'), 'longPress');
      expect(screen.getByText('Save')).toBeOnTheScreen();
    });

    test('is asked about only when there is one', async () => {
      const first = await open(EDIT_LINK);
      await back();
      expect(router.back).toHaveBeenCalledTimes(1);
      await write(`${ORIGINAL}!`);
      await write(ORIGINAL);
      await back();
      expect(router.back).toHaveBeenCalledTimes(2);
      expect(screen.queryByText(CHANGES_TITLE)).toBeNull();
      await write('');
      await back();
      expect(screen.getByText(CHANGES_TITLE)).toBeOnTheScreen();
      expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
      await fireEvent.press(button('Delete'));
      expect(router.back).toHaveBeenCalledTimes(3);
      await first.unmount();
      await open(EDIT_LINK);
      expect(value()).toBe(ORIGINAL);
    });

    test('that was not saved is there again, but not for another post', async () => {
      const otherLink = EDIT_LINK.replace(String(OWN_POST_ID), '990000147');
      const page = site.forms[EDIT_LINK] as string;
      site.forms[otherLink] = page.replaceAll(String(OWN_POST_ID), '990000147');
      const first = await open(EDIT_LINK);
      await write('შეცვლილი');
      await first.unmount();
      const other = await open(otherLink);
      expect(value()).toBe(ORIGINAL);
      await other.unmount();
      await open(EDIT_LINK);
      expect(value()).toBe('შეცვლილი');
    });

    test('that was saved is not kept', async () => {
      const first = await open(EDIT_LINK);
      await write('შეცვლილი');
      await fireEvent.press(button('Save'));
      expect(await screen.findByText('The post was changed.')).toBeOnTheScreen();
      expect([sent('CODE'), sent('p'), sent('Post')]).toEqual([
        ['09'],
        [String(OWN_POST_ID)],
        ['შეცვლილი'],
      ]);
      await first.unmount();
      await open(EDIT_LINK);
      expect(value()).toBe(ORIGINAL);
    });

    test.each([
      ['a page', {}],
      ['the changed post', { post: String(OWN_POST_ID) }],
    ])('shows in the topic that was open at %s', async (_, params) => {
      jest
        .mocked(router.dismissTo)
        .mockImplementationOnce((href) =>
          setRouteParams({ ...(href as { params: Record<string, string> }).params, link: EDIT_LINK }),
        );
      setRouteParams({ id: String(OWN_TOPIC_ID), ...params, link: EDIT_LINK });
      await renderWithProviders(
        <>
          <TopicScreen />
          <ComposeScreen />
        </>,
        { staleTime: 60_000 },
      );
      await screen.findByTestId('post-list');
      await screen.findByTestId('posting-text');
      const topicPages = () => site.log().filter((line) => /showtopic=\d+&st=/.test(line)).length;
      expect(topicPages()).toBe(1);
      site.topic = ownPostPage().replace(
        /(<!-- THE POST 990000148 -->\s*<div class='postcolor'>)[^<]*/,
        '$1 შეცვლილი',
      );
      await write('შეცვლილი');
      await fireEvent.press(button('Save'));
      await screen.findByText('The post was changed.');
      expect(router.dismissTo).toHaveBeenCalledWith({
        pathname: '/topic/[id]',
        params: { id: String(OWN_TOPIC_ID), post: String(OWN_POST_ID) },
      });
      expect(router.push).not.toHaveBeenCalled();
      await waitFor(() => expect(topicPages()).toBe(2));
      await renderAllRows('post-list');
      expect(await screen.findByText('შეცვლილი')).toBeOnTheScreen();
    });

    test('that the forum does not confirm is looked for in the topic below', async () => {
      setRouteParams({ id: String(OWN_TOPIC_ID), link: EDIT_LINK });
      await renderWithProviders(
        <>
          <TopicScreen />
          <ComposeScreen />
        </>,
        { staleTime: 60_000 },
      );
      await screen.findByTestId('post-list');
      await screen.findByTestId('posting-text');
      const topicPages = () => site.log().filter((line) => /showtopic=\d+&st=/.test(line)).length;
      expect(topicPages()).toBe(1);
      site.answer = new Error('Network request failed');
      await write('შეცვლილი');
      await fireEvent.press(button('Save'));
      await screen.findByText(/did not confirm the change/);
      await waitFor(() => expect(topicPages()).toBe(2));
    });

    test('that the forum refuses keeps the text and says why', async () => {
      site.answer = formAgainPage('You must enter a post');
      await open(EDIT_LINK);
      await write('  ');
      await fireEvent.press(button('Save'));
      expect(screen.getByText('Write something first.')).toBeOnTheScreen();
      expect(site.sent()).toEqual([]);
      await write('მოკლე');
      await fireEvent.press(button('Save'));
      expect(await screen.findByText(`${EDIT_FAILED}\nYou must enter a post`)).toBeOnTheScreen();
      expect(value()).toBe('მოკლე');
      site.answer = new Error('Network request failed');
      await fireEvent.press(button('Save'));
      expect(
        await screen.findByText(
          'The forum did not confirm the change. Check the post before you save again.',
        ),
      ).toBeOnTheScreen();
      expect(router.dismissTo).not.toHaveBeenCalled();
    });

    test('can be previewed', async () => {
      await open(EDIT_LINK);
      await fireEvent.press(button('Preview'));
      expect(await screen.findByTestId('posting-preview')).toBeOnTheScreen();
      expect([sent('CODE'), sent('submit')]).toEqual([['09'], [undefined]]);
    });

    test('whose form cannot be loaded says so', async () => {
      site.forms[EDIT_LINK] = new Error('Network request failed');
      setRouteParams({ link: EDIT_LINK });
      await renderWithProviders(<ComposeScreen />);
      expect(
        await screen.findByText('The post could not be opened for editing.'),
      ).toBeOnTheScreen();
      expect(screen.getByTestId('header-title')).toHaveTextContent('Edit post');
    });
  });

  describe('the keyboard', () => {
    const FIELDS = ['title', 'description', 'quote', 'text'];
    const focused = () =>
      FIELDS.filter((name) => screen.queryByTestId(`posting-${name}`)?.props.autoFocus);

    test.each([
      ['a reply', REPLY_LINK, 'text'],
      ['a quote', QUOTE_LINK, 'text'],
      ['a new topic', NEW_TOPIC_LINK, 'title'],
      ['a change', EDIT_LINK, 'text'],
    ])('for %s opens for one field', async (_, link, name) => {
      await open(link);
      expect(focused()).toEqual([name]);
    });

    test('never opens for the quote, even one that was emptied', async () => {
      const first = await open(QUOTE_LINK);
      await write('', 'quote');
      await write('გამარჯობა');
      await first.unmount();
      await open(QUOTE_LINK);
      expect(value('quote')).toBe('');
      expect(focused()).toEqual(['text']);
    });

    test('does not open again after a preview or a refusal', async () => {
      site.answer = closedTopicError();
      await open(NEW_TOPIC_LINK);
      // `autoFocus` acts when a field is mounted, so it must stay the same one.
      const title = field('title');
      await write('სათაური', 'title');
      await write('ტექსტი');
      await fireEvent.press(button('Preview'));
      await screen.findByTestId('posting-preview');
      await back();
      await fireEvent.press(button('Post'));
      await screen.findByText(`${FAILED}\nSorry, this topic has been locked`);
      expect(focused()).toEqual(['title']);
      expect(field('title')).toBe(title);
    });
  });

  test('says why there is no form, and asks again only when told to', async () => {
    site.forms[REPLY_LINK] = closedTopicError();
    setRouteParams({ link: REPLY_LINK });
    await renderWithProviders(<ComposeScreen />);
    expect(await screen.findByText('Sorry, this topic has been locked')).toBeOnTheScreen();
    site.forms[REPLY_LINK] = new Error('Network request failed');
    await fireEvent.press(button('Retry'));
    expect(await screen.findByText('The posting form could not be loaded.')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(2);
  });

  test('requests nothing for a guest or for a link of another kind', async () => {
    setRouteParams({ link: 'https://forum.ge/?act=Post&CODE=09&f=28&t=5&p=6' });
    await renderWithProviders(<ComposeScreen />);
    expect(await screen.findByText('This page does not exist or was removed.')).toBeOnTheScreen();
    await act(async () => {
      setRouteParams({ link: REPLY_LINK });
      await signIn(null);
    });
    expect(screen.getByText('This page is not open to guests.')).toBeOnTheScreen();
    expect(site.requests).toEqual([]);
  });

  test('speaks Georgian', async () => {
    await settings.set('language', 'ka');
    await open(QUOTE_LINK);
    expect(screen.getByTestId('header-title')).toHaveTextContent('პასუხი');
    expect(button('დაპოსტვა')).toBeEnabled();
    expect(button('წინასწარი ნახვა')).toBeEnabled();
    expect(button('მუქი')).toBeEnabled();
    expect(screen.getByLabelText('პოსტის ტექსტი')).toBeOnTheScreen();
    await fireEvent.press(button('დაპოსტვა'));
    expect(screen.getByText('ჯერ ტექსტი დაწერეთ.')).toBeOnTheScreen();
  });
});
