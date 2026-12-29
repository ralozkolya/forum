import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import ComposeScreen from '@/app/compose';
import ForumScreen from '@/app/forum/[id]';
import TopicScreen from '@/app/topic/[id]';
import { clearDrafts } from '@/lib/drafts';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { MEMBER } from '@/lib/testing/forumAccount';
import { renderAllRows } from '@/lib/testing/list';
import { pressMenuButton } from '@/lib/testing/menu';
import { pressBack, setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { TOPIC_ID } from '@/lib/testing/moderationSite';
import { BROWSER_USER_AGENT } from '@/lib/testing/mockWebView';
import {
  closedTopicError,
  closedTopicPage,
  EMOTICONS_LINK,
  floodPage,
  FORUM_ID,
  installPostingSite,
  NEW_POST_ID,
  NEW_TOPIC_LINK,
  QUOTE_LINK,
  REPLY_LINK,
} from '@/lib/testing/postingSite';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const FAILED = 'The post could not be sent. Your text is kept. Try again.';
const UNSURE = 'The forum did not confirm the post. Check the topic before you send it again.';
const DISCARD_TITLE = 'Delete what you have written?';

const realFetch = globalThis.fetch;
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
  clearDrafts();
  await browserSession.clear();
  await signIn(MEMBER);
  snackbarMessage.set(null);
  setScreenFocused(true);
  site = installPostingSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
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
    setRouteParams({ link: 'https://forum.ge/?act=Post&CODE=08&f=28&t=5&p=6' });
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
