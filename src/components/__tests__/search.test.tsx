import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { FlatList } from 'react-native';

import { memberSession } from '@/api/memberSession';
import { sendSearch } from '@/api/search';
import { browserSession } from '@/api/session';
import ForumScreen from '@/app/forum/[id]';
import HomeScreen from '@/app/index';
import SearchScreen from '@/app/search';
import SearchResultsScreen from '@/app/search/results';
import TopicScreen from '@/app/topic/[id]';
import { settings } from '@/lib/settings';
import { MEMBER, memberHome } from '@/lib/testing/forumAccount';
import { renderAllRows } from '@/lib/testing/list';
import { pressMenuButton } from '@/lib/testing/menu';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { topicPage } from '@/lib/testing/moderationSite';
import { renderWithProviders } from '@/lib/testing/render';
import {
  CHALLENGE_ANSWER,
  floodPage,
  FORM_URL,
  guestPage,
  installSearchSite,
  nothingFoundPage,
  postsPage,
  RESULTS_URL,
  SEND_URL,
  TOPIC_PAGES_URL,
  topicsPage,
} from '@/lib/testing/searchSite';
import { parseSearchForm } from '@/parsers/search';

import { fixture } from '../../../fixtures/load';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const WORD = 'ველოსიპედი';
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installSearchSite>;

const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const advanced = () => screen.queryByTestId('advanced-search');
const words = () => screen.getByTestId('search-words');
const fieldsSent = () => new URLSearchParams(site.sent().at(-1)?.body ?? '');
// As harsh as the app's own defaults, or harsher.
const DEFAULTS = { staleTime: 0, retry: 2, retryDelay: 1 };

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await signIn(MEMBER);
  setRouteParams({});
  setScreenFocused(true);
  site = installSearchSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('Search', () => {
  async function open(params = {}) {
    setRouteParams(params);
    await renderWithProviders(<SearchScreen />, DEFAULTS);
    await waitFor(() => expect(site.log()).toEqual([`GET ${FORM_URL}`]));
  }
  async function openAdvanced(params = {}) {
    await open(params);
    await fireEvent.press(screen.getByText('Advanced search'));
    await screen.findByTestId('advanced-search');
  }
  const type = (text: string) => fireEvent.changeText(words(), text);

  test('shows only the words, the button and a closed section at first', async () => {
    await open();
    expect(screen.getByPlaceholderText('Search the forum')).toBeOnTheScreen();
    expect(button('Search')).toBeOnTheScreen();
    expect(advanced()).toBeNull();
    expect(screen.queryByText('Forums')).toBeNull();
    expect(screen.queryByText(/^Changed/)).toBeNull();
    expect(screen.getByRole('button', { name: /Advanced search/ })).toBeCollapsed();
  });

  test('the section opens and closes, and has every option of the form', async () => {
    await openAdvanced();
    for (const title of ['Forums', 'Include subforums', 'Search in', 'Date', 'Sort by']) {
      expect(screen.getByText(title)).toBeOnTheScreen();
    }
    expect(screen.getByText('All forums')).toBeOnTheScreen();
    expect(screen.getByText('30 days ago')).toBeOnTheScreen();
    expect(screen.getByText('Last post')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Advanced search'));
    expect(advanced()).toBeNull();
  });

  test('sends the words once and hands the address to the results', async () => {
    await open();
    await type(WORD);
    await press('Search');
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/search/results',
        params: { url: RESULTS_URL, query: WORD },
      }),
    );
    expect(site.log()).toEqual([`GET ${FORM_URL}`, `POST ${SEND_URL}`]);
    expect(fieldsSent().get('keywords')).toBe(WORD);
  });

  test('the key of the keyboard searches too, and two quick presses send one search', async () => {
    await open();
    await type(WORD);
    await act(async () => {
      words().props.onSubmitEditing();
      words().props.onSubmitEditing();
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1));
    expect(site.sent()).toHaveLength(1);
  });

  test('sends what was chosen, tells what differs, and resets it', async () => {
    await openAdvanced();
    await type(WORD);
    await fireEvent.press(screen.getByText('Titles only'));
    await fireEvent.press(screen.getByText('Forums'));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'General Discussion' }));
    await press('Done');
    await fireEvent.press(screen.getByText('Date'));
    await fireEvent.press(screen.getByText('Any date'));
    expect(screen.getByText('Changed: Forums, Search in, Date')).toBeOnTheScreen();
    // Without a date there is nothing to be newer than.
    expect(screen.queryByText('Newer')).toBeNull();

    await press('Search');
    await waitFor(() => expect(site.sent()).toHaveLength(1));
    const sent = fieldsSent();
    expect(sent.getAll('forums[]')).toEqual(['19']);
    expect(sent.get('search_in')).toBe('titles');
    expect(sent.get('prune')).toBe('0');

    await fireEvent.press(screen.getByText('Reset options'));
    expect(screen.queryByText(/^Changed/)).toBeNull();
    expect(screen.getByText('All forums')).toBeOnTheScreen();
    expect(words().props.value).toBe(WORD);
  });

  test('starts with the forum it was opened from', async () => {
    await open({ forum: '38' });
    expect(await screen.findByText('Changed: Forums')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Advanced search'));
    expect(screen.getByText('სპორტი')).toBeOnTheScreen();
    await type(WORD);
    await press('Search');
    await waitFor(() => expect(fieldsSent().getAll('forums[]')).toEqual(['38']));
  });

  test('does not send words that are too short', async () => {
    await open();
    expect(button('Search')).toBeDisabled();
    await type('ab');
    await press('Search');
    expect(screen.getByText('Enter at least 3 characters.')).toBeOnTheScreen();
    expect(site.sent()).toEqual([]);
  });

  test.each([
    ['nothing found', nothingFoundPage(), 'Nothing was found.'],
    [
      'flood control',
      floodPage(20),
      'The forum limits how often you can search. Try again in 20 seconds.',
    ],
    ['a failure', new Error('offline'), 'The search could not be completed. Try again.'],
  ])('tells of %s without searching again', async (_, answer, text) => {
    site.answer = answer;
    await open();
    await type(WORD);
    await press('Search');
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(site.sent()).toHaveLength(1);
    expect(router.push).not.toHaveBeenCalled();
  });

  test('offers the browser check, and does not search by itself afterwards', async () => {
    site.answer = CHALLENGE_ANSWER;
    await open();
    await type(WORD);
    await press('Search');
    await fireEvent.press(await screen.findByText('Verify'));
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/verify' }));
    await act(async () => setScreenFocused(false));
    await act(async () => setScreenFocused(true));
    expect(site.sent()).toHaveLength(1);
  });

  test('asks a guest to sign in, and the forum for nothing', async () => {
    await signIn(null);
    await renderWithProviders(<SearchScreen />);
    expect(
      screen.getByText('Only signed-in members can search the forum.'),
    ).toBeOnTheScreen();
    await press('Sign in');
    expect(router.push).toHaveBeenCalledWith('/sign-in');
    expect(site.requests).toEqual([]);
  });

  test('starts over when a member whose session had ended signs in again', async () => {
    site.form = guestPage();
    await open();
    expect(await screen.findByText('Sign in')).toBeOnTheScreen();
    site.form = fixture('member/search-form.html');
    await act(() => signIn({ ...MEMBER }));
    await screen.findByTestId('search-words');
    await waitFor(() => expect(site.requests).toHaveLength(2));
  });

  test('a form that could not be loaded is asked for again only by the button', async () => {
    site.form = new Error('offline');
    await open();
    expect(await screen.findByText('The search form could not be loaded.')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(1);
    site.form = fixture('member/search-form.html');
    await press('Retry');
    await type(WORD);
    await waitFor(() => expect(button('Search')).toBeEnabled());
  });

  test('is in Georgian', async () => {
    await settings.set('language', 'ka');
    await open();
    expect(screen.getByTestId('header-title')).toHaveTextContent('ძებნა');
    expect(screen.getByPlaceholderText('ფორუმში ძებნა')).toBeOnTheScreen();
    expect(screen.getByText('გაფართოებული ძებნა')).toBeOnTheScreen();
    site.answer = nothingFoundPage();
    await type(WORD);
    await press('ძებნა');
    expect(await screen.findByText('ვერაფერი მოიძებნა.')).toBeOnTheScreen();
  });
});

describe('Search results', () => {
  const PAGE_2 = `GET ${TOPIC_PAGES_URL}&st=25`;

  beforeEach(async () => {
    const form = parseSearchForm(fixture('member/search-form.html'));
    await sendSearch(form, { ...form.defaults, words: WORD, memberName: '' });
    site.requests.length = 0;
    setRouteParams({ url: RESULTS_URL, query: WORD });
  });
  const open = () => renderWithProviders(<SearchResultsScreen />, DEFAULTS);

  test('shows topics with their forum, and opens one', async () => {
    await open();
    expect(await screen.findByText('მთის ველოსიპედის არჩევა')).toBeOnTheScreen();
    expect(screen.getByTestId('header-title')).toHaveTextContent(WORD);
    expect(screen.getByText('სპორტი')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('მთის ველოსიპედის არჩევა'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/topic/[id]',
      params: { id: '900001003', title: 'მთის ველოსიპედის არჩევა' },
    });
    expect(site.log()).toEqual([`GET ${RESULTS_URL}`]);
  });

  test('shows posts with their text, and opens the topic at one', async () => {
    site.results = () => postsPage();
    await open();
    await fireEvent.press(await screen.findByText('ახალი პასუხი'));
    expect(screen.getByText(/^user554 · .* · სპორტი$/)).toBeOnTheScreen();
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/topic/[id]',
      params: { id: '900001001', title: WORD, post: '990001002' },
    });
  });

  test('asks for another page only when it is wanted, and not twice', async () => {
    await open();
    expect(await screen.findByText('Page 1 of 3')).toBeOnTheScreen();
    await renderAllRows('search-results');
    expect(site.requests).toHaveLength(1);
    await press('Next page');
    expect(await screen.findByText('Page 2 of 3')).toBeOnTheScreen();
    await waitFor(() => expect(site.log()).toEqual([`GET ${RESULTS_URL}`, PAGE_2]));
    await press('Previous page');
    expect(await screen.findByText('Page 1 of 3')).toBeOnTheScreen();
    await press('Next page');
    expect(await screen.findByText('Page 2 of 3')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(2);
  });

  test('tells of flood control, and tries again only when asked to', async () => {
    site.results = () => floodPage(20);
    await open();
    expect(await screen.findByText(/Try again in 20 seconds\.$/)).toBeOnTheScreen();
    expect(site.requests).toHaveLength(1);
    site.results = () => topicsPage();
    await press('Retry');
    expect(await screen.findByText('Page 1 of 3')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(2);
  });

  test.each([
    ['nothing', nothingFoundPage(), 'Nothing was found.'],
    ['an error', new Error('offline'), 'Could not reach the forum. Check your connection.'],
    ['a browser check', CHALLENGE_ANSWER, /^The forum is asking for a browser check/],
  ])('tells of %s', async (_, answer, text) => {
    site.results = () => answer;
    await open();
    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(screen.queryByText('Open in browser')).toBeNull();
    expect(site.requests).toHaveLength(1);
  });

  test('does nothing for an address that no search here gave', async () => {
    setRouteParams({ url: RESULTS_URL.replace(/searchid=0+/, 'searchid=abc') });
    await open();
    expect(await screen.findByText(/does not exist/)).toBeOnTheScreen();
    expect(site.requests).toEqual([]);
  });
});

describe('The ways to the search', () => {
  test('from the home screen', async () => {
    site.other = () => memberHome();
    await renderWithProviders(<HomeScreen />);
    await fireEvent.press(await screen.findByLabelText('Search'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/search', params: {} });
  });

  test('from a forum', async () => {
    site.other = () => fixture('member/forum.html');
    setRouteParams({ id: '29' });
    await renderWithProviders(<ForumScreen />);
    await screen.findByTestId('topic-list');
    await pressMenuButton('More options');
    await fireEvent.press(screen.getByText('Search in this forum', { includeHiddenElements: true }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/search', params: { forum: '29' } });
  });
});

test('a topic opened at a post asks where the post is, then for that page, and goes to it', async () => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToIndex').mockImplementation(() => {});
  site.other = (url) =>
    url.includes('view=findpost')
      ? { status: 302, headers: { location: 'https://forum.ge/?showtopic=900000488&f=&st=15&#entry1' }, html: '' }
      : topicPage();
  setRouteParams({ id: '900000488', post: '990000152' });
  await renderWithProviders(<TopicScreen />);
  expect(await screen.findByTestId('post-list')).toBeOnTheScreen();
  expect(site.log().slice(0, 2)).toEqual([
    'GET https://forum.ge/?showtopic=900000488&view=findpost&p=990000152',
    'GET https://forum.ge/?showtopic=900000488&st=15',
  ]);
  const { index } = scroll.mock.calls[0][0];
  expect(screen.getByTestId('post-list').props.data[index].key).toBe('990000152-header');
  scroll.mockRestore();
});
