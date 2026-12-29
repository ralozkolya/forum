import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState, type ReactElement } from 'react';

import CategoryScreen from '@/app/category/[id]';
import ForumScreen from '@/app/forum/[id]';
import HomeScreen from '@/app/index';
import TopicScreen from '@/app/topic/[id]';
import ProfileScreen from '@/app/user/[id]';
import VerifyScreen from '@/app/verify';
import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import { queryClient } from '@/lib/queryClient';
import { installFakeSite } from '@/lib/testing/fakeSite';
import { MEMBER } from '@/lib/testing/forumAccount';
import { renderAllRows, scrollToEnd } from '@/lib/testing/list';
import { setRouteParams } from '@/lib/testing/mockRouter';
import { BROWSER_USER_AGENT, CHALLENGE, webViewReports } from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';

import { fixture, idsIn } from '../../fixtures/load';

jest.mock('@/api/facebookVideo', () => ({
  fetchFacebookVideo: async () => ({ aspectRatio: null, posterUrl: null }),
}));
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const HOME = 'https://forum.ge/';
const categoryPage = (id: number) => `${HOME}?act=SC&c=${id}`;
const forumPage = (id: number, offset = 0) =>
  `${HOME}?showforum=${id}&prune_day=100&sort_key=last_post&sort_by=Z-A&st=${offset}`;
const topicPage = (id: number, offset = 0) => `${HOME}?showtopic=${id}&st=${offset}`;

const realFetch = globalThis.fetch;
let site: ReturnType<typeof installFakeSite>;
let consoleError: jest.SpyInstance;
let consoleWarn: jest.SpyInstance;

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await memberSession.set(null);
  setRouteParams({});
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  const logged = [...consoleError.mock.calls, ...consoleWarn.mock.calls];
  consoleError.mockRestore();
  consoleWarn.mockRestore();
  globalThis.fetch = realFetch;
  expect(logged).toEqual([]);
  site.assertPolite();
});

async function open(
  screenUnderTest: ReactElement,
  params: Record<string, string>,
  pages: Parameters<typeof installFakeSite>[0],
) {
  site = installFakeSite(pages);
  setRouteParams(params);
  await renderWithProviders(screenUnderTest, queryClient.getDefaultOptions().queries);
}

const postCount = () => screen.getAllByLabelText(/^Actions for post \d+$/).length;
const topicCount = () => screen.getAllByText(/^by /).length;

describe('Home', () => {
  beforeEach(async () => {
    await open(<HomeScreen />, {}, { [HOME]: 'home/home.html' });
    await screen.findByText('საერთო ფორუმი');
    await renderAllRows('category-list');
  });

  test('shows every category, and a forum with its description and subforum', () => {
    expect(screen.getByText('საერთო ფორუმი')).toBeOnTheScreen();
    expect(screen.getByText('თემატური ფორუმი')).toBeOnTheScreen();
    expect(screen.getByText('ტექნიკური კონფერენცია')).toBeOnTheScreen();
    // Every forum but the redirect one has counts.
    expect(screen.getAllByText(/ topics? · .* posts?$/)).toHaveLength(36);
    expect(screen.getByText('ქალი და მამაკაცი')).toBeOnTheScreen();
    expect(screen.getByText('სიყვარული და რომანტიკა')).toBeOnTheScreen();
    expect(screen.getByText('სექსი')).toBeOnTheScreen();
  });

  test('rows open their forum, the redirect row opens its category', async () => {
    await fireEvent.press(screen.getByText('ქალი და მამაკაცი'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/forum/[id]',
      params: { id: '20', name: 'ქალი და მამაკაცი' },
    });
    await fireEvent.press(screen.getByText('ყიდვა - გაყიდვა - გაცვლა'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/category/[id]', params: { id: '36' } });
  });
});

const BLOCKED = {
  status: 403,
  headers: { 'cf-mitigated': 'challenge' },
  html: '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>',
};

// Presents the verify route over a screen, the way the root stack does.
function WithVerifyRoute({ children }: { children: ReactElement }) {
  const [verifying, setVerifying] = useState(false);
  jest.mocked(router.push).mockImplementation((href) => {
    if (typeof href !== 'object' || href.pathname !== '/verify') return;
    router.setParams(href.params as Record<string, string>);
    setVerifying(true);
  });
  jest.mocked(router.back).mockImplementation(() => setVerifying(false));
  return (
    <>
      {children}
      {verifying ? <VerifyScreen /> : null}
    </>
  );
}

describe('Browser check', () => {
  afterEach(() => {
    jest.mocked(router.push).mockReset();
    jest.mocked(router.back).mockReset();
  });

  async function passCheckFromHome(next: Parameters<typeof installFakeSite>[0]) {
    await open(<WithVerifyRoute><HomeScreen /></WithVerifyRoute>, {}, { [HOME]: BLOCKED });
    await fireEvent.press(await screen.findByText('Verify'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/verify', params: { url: HOME } });
    expect(site.sentHeaders[0]).not.toHaveProperty('User-Agent');

    site = installFakeSite(next);
    await webViewReports(CHALLENGE);
    expect(site.requested).toEqual([]);
    await webViewReports();
  }

  test('passing it reloads Home with the User-Agent of the browser view', async () => {
    await passCheckFromHome({ [HOME]: 'home/home.html' });
    expect(await screen.findByText('საერთო ფორუმი')).toBeOnTheScreen();
    expect(screen.queryByTestId('verify-webview')).toBeNull();
    expect(site.requested).toEqual([HOME]);
    expect(site.sentHeaders[0]).toMatchObject({ 'User-Agent': BROWSER_USER_AGENT });
  });

  test('a forum that still refuses the app is explained, without another attempt', async () => {
    await passCheckFromHome({ [HOME]: BLOCKED });
    expect(await screen.findByText(/still refuses this app/)).toBeOnTheScreen();
    expect(screen.getByText('Open in browser')).toBeOnTheScreen();
    expect(screen.getByText('Verify again')).toBeOnTheScreen();
    expect(screen.queryByText('Retry')).toBeNull();
    expect(screen.queryByText(/does not unblock the app/)).toBeNull();
    expect(site.requested).toEqual([HOME]);
  });

  test('a blocked next page offers the check, then loads only that page', async () => {
    const first = forumPage(28);
    const second = forumPage(28, 40);
    await open(
      <WithVerifyRoute><ForumScreen /></WithVerifyRoute>,
      { id: '28' },
      { [first]: 'forum/f28-p1.html', [second]: BLOCKED },
    );
    await screen.findByText('Subforums');
    await renderAllRows('topic-list');
    await scrollToEnd('topic-list');
    expect(await screen.findByText(/asking for a browser check/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Verify'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/verify', params: { url: second } });

    site = installFakeSite({ [second]: 'forum/f28-sort-title.html' });
    await webViewReports();
    await waitFor(() => expect(screen.queryByText(/asking for a browser check/)).toBeNull());
    expect(site.requested).toEqual([second]);
  });
});

test('Home explains a browser check and does not retry it by itself', async () => {
  await open(
    <HomeScreen />,
    {},
    {
      [HOME]: BLOCKED,
    },
  );
  expect(await screen.findByText(/asking for a browser check/)).toBeOnTheScreen();
  expect(screen.getByText(/does not unblock the app/)).toBeOnTheScreen();
  expect(site.requested).toEqual([HOME]);

  await fireEvent.press(screen.getByText('Open in browser'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(HOME);

  site = installFakeSite({ [HOME]: 'home/home.html' });
  await fireEvent.press(screen.getByText('Retry'));
  expect(await screen.findByText('საერთო ფორუმი')).toBeOnTheScreen();
});

// The redirect forum, in category 17, has no counts.
test.each([
  [36, 6, 6],
  [35, 21, 21],
  [17, 13, 12],
])('Category %i lists its %i forums', async (id, count, withCounts) => {
  await open(<CategoryScreen />, { id: String(id) }, { [categoryPage(id)]: `home/cat${id}.html` });
  await screen.findByTestId('category-list');
  await renderAllRows('category-list');
  expect(screen.getAllByText(/ topics? · .* posts?$/)).toHaveLength(withCounts);
  expect(screen.queryAllByText('ყიდვა - გაყიდვა - გაცვლა')).toHaveLength(count - withCounts);
  expect(screen.getByTestId('header-title')).not.toHaveTextContent('Category');
});

describe('Forum', () => {
  test('shows subforums, pinned and normal topics, then appends the next page', async () => {
    await open(
      <ForumScreen />,
      { id: '28' },
      { [forumPage(28)]: 'forum/f28-p1.html', [forumPage(28, 40)]: 'forum/f28-sort-title.html' },
    );
    await screen.findByText('Subforums');
    await renderAllRows('topic-list');
    expect(site.requested).toEqual([forumPage(28)]);

    expect(screen.getAllByText(/ topics? · .* posts?$/)).toHaveLength(6);
    expect(screen.getByText('RPG, STRATEGY & ADVENTURE')).toBeOnTheScreen();
    expect(screen.getByText('Pinned')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Pinned')).toHaveLength(6);
    expect(screen.getByText('ვთყტჟოაბიწშჟლ უჩხჰშზუ ყდვკოტ')).toBeOnTheScreen();
    expect(screen.getByText('Topics')).toBeOnTheScreen();
    expect(screen.getByText('YIC Net Udryhcw')).toBeOnTheScreen();
    expect(topicCount()).toBe(40);

    await scrollToEnd('topic-list');
    await renderAllRows('topic-list');
    expect(site.requested).toEqual([forumPage(28), forumPage(28, 40)]);
    expect(screen.getByText('!!Tgblu nto Numiql!!')).toBeOnTheScreen();
    // The two listings share one topic.
    expect(topicCount()).toBe(79);
    expect(screen.getAllByText('8 პკქბეჭჟკ მრშთრ dp-pj იპბსლმაწჯზდპგ.')).toHaveLength(1);
  });

  test.each([
    [45, 'f45', 'This page is not open to guests.'],
    [999999, 'f999999', 'This page does not exist or was removed.'],
  ])('forum %i shows its error state', async (id, name, message) => {
    await open(<ForumScreen />, { id: String(id) }, { [forumPage(id)]: `forum/${name}.html` });
    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.getByText('Open in browser')).toBeOnTheScreen();
    expect(screen.queryByText(/does not unblock the app/)).toBeNull();
    expect(site.requested).toHaveLength(1);
  });

  test('does not call a member a guest', async () => {
    await memberSession.set(MEMBER);
    await open(<ForumScreen />, { id: '45' }, { [forumPage(45)]: 'member/no-permission.html' });
    expect(
      await screen.findByText('Your account does not have access to this page.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/guests/)).toBeNull();
  });

  test('shows the empty state', async () => {
    await open(<ForumScreen />, { id: '85' }, { [forumPage(85)]: 'forum/f85-empty.html' });
    expect(await screen.findByText('No topics in this forum.')).toBeOnTheScreen();
  });

  test.each([
    [24, 'f24-p1'],
    [29, 'f29-p1'],
    [29, 'f29-p2'],
    [48, 'f48'],
    [85, 'f85'],
    [98, 'f98'],
  ])('forum %i renders every topic of %s', async (id, name) => {
    const file = `forum/${name}.html`;
    await open(<ForumScreen />, { id: String(id) }, { [forumPage(id)]: file });
    await screen.findByTestId('topic-list');
    await renderAllRows('topic-list');
    expect(topicCount()).toBe(
      idsIn(fixture(file), /<!-- Begin (?:Pinned )?Topic Entry (\d+) -->/g).length,
    );
  });
});

describe('Topic', () => {
  test('shows posts with quotes and moves between pages', async () => {
    const id = 900000157;
    await open(
      <TopicScreen />,
      { id: String(id) },
      {
        [topicPage(id)]: 'topic/long-p1.html',
        [topicPage(id, 15)]: 'topic/long-p2.html',
        [topicPage(id, 1320)]: 'topic/long-last.html',
      },
    );
    await screen.findByText('Page 1 of 89');
    await renderAllRows('post-list');
    expect(postCount()).toBe(15);
    expect(screen.getByText('user220')).toBeOnTheScreen();
    expect(screen.getAllByText('user224 · 7 Nov 2026, 18:53')).toHaveLength(4);

    await fireEvent.press(screen.getByLabelText('Next page'));
    expect(await screen.findByText('#16')).toBeOnTheScreen();
    await renderAllRows('post-list');
    expect(screen.getByText('Page 2 of 89')).toBeOnTheScreen();
    expect(screen.queryByText('#1')).toBeNull();
    expect(postCount()).toBe(15);
    expect(screen.getByText('user203')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Page 2 of 89'));
    await fireEvent.changeText(await screen.findByTestId('text-input-outlined'), '89');
    await fireEvent.press(screen.getByText('Go'));
    expect(await screen.findByText('#1321')).toBeOnTheScreen();
    await renderAllRows('post-list');
    expect(postCount()).toBe(8);
    expect(site.requested).toEqual([topicPage(id), topicPage(id, 15), topicPage(id, 1320)]);
  });

  test('shows the choices of a poll the member has not voted in', async () => {
    const id = 900000488;
    await open(<TopicScreen />, { id: String(id) }, { [topicPage(id)]: 'member/topic-poll.html' });
    expect(await screen.findByText('rafthrks lczrgx')).toBeOnTheScreen();
    expect(screen.getByText('The results are shown after you vote.')).toBeOnTheScreen();
    expect(screen.queryByTestId('poll-bar-0')).toBeNull();
    expect(screen.queryByText(/^Total votes/)).toBeNull();
  });

  test('shows a poll', async () => {
    const id = 900000178;
    await open(<TopicScreen />, { id: String(id) }, { [topicPage(id)]: 'topic/poll.html' });
    expect(
      await screen.findByText('ხპჰგდ ისრყ ზუქგძუეზჭაჩძწ ჩლკო ეთრრხოელათირ? - თაპქნჰდხჭა კეფრ'),
    ).toBeOnTheScreen();
    expect(screen.getByText('37 რგთმსძჯძო')).toBeOnTheScreen();
    expect(screen.getByText('237 votes · 82%')).toBeOnTheScreen();
    expect(screen.getByText('2 ლგყწაინ')).toBeOnTheScreen();
    expect(screen.getByText('52 votes · 18%')).toBeOnTheScreen();
    expect(screen.getByText('Total votes: 289')).toBeOnTheScreen();
  });

  test('shows images, and spoilers that open on press', async () => {
    const id = 900000361;
    await open(<TopicScreen />, { id: String(id) }, { [topicPage(id)]: 'topic/movies.html' });
    await screen.findByTestId('post-list');
    await renderAllRows('post-list');
    expect(postCount()).toBe(15);
    const images = screen.getAllByTestId('body-image').length;
    expect(images).toBeGreaterThanOrEqual(8);

    const hidden = /მკფჩჯიხჰ ლუქჭყზრუჰე კსდჟრწ ცუ მსშჭჟძკაჭრ/;
    expect(screen.queryByText(hidden)).toBeNull();
    const spoilers = screen.getAllByText(/სპოილერის ნახვისთვის დააწკაპუნეთ/);
    expect(spoilers).toHaveLength(6);
    for (const spoiler of spoilers) await fireEvent.press(spoiler);
    expect(screen.getByText(hidden)).toBeOnTheScreen();
    expect(screen.getAllByTestId('body-image').length).toBeGreaterThan(images);
  });

  test('shows code blocks', async () => {
    const id = 900000262;
    await open(<TopicScreen />, { id: String(id) }, { [topicPage(id)]: 'topic/old-code.html' });
    await screen.findByTestId('post-list');
    await renderAllRows('post-list');
    expect(screen.getByText(/esg>>u;\s+ujbqvo \(e\)/)).toBeOnTheScreen();
    expect(screen.getByText(/^lphwvumro BLcyu9\.Lpcor8Ugmat/)).toBeOnTheScreen();
    expect(screen.getByText(/^\$qbnof = k\("Pahs8->wmep2"\);/)).toBeOnTheScreen();
  });

  test('shows the not-found state', async () => {
    await open(<TopicScreen />, { id: '1' }, { [topicPage(1)]: 'topic/invalid.html' });
    expect(await screen.findByText('This page does not exist or was removed.')).toBeOnTheScreen();
    expect(site.requested).toHaveLength(1);
  });

  test.each([
    ['android', 900000359],
    ['maybe-poll', 900000159],
    ['old-prog', 900000235],
    ['short', 900000160],
  ])('renders every post of %s', async (name, id) => {
    const file = `topic/${name}.html`;
    await open(<TopicScreen />, { id: String(id) }, { [topicPage(id)]: file });
    await screen.findByTestId('post-list');
    await renderAllRows('post-list');
    expect(postCount()).toBe(idsIn(fixture(file), /<!--Begin Msg Number (\d+)-->/g).length);
  });
});

describe('Profile', () => {
  const profilePage = (id: number) => `${HOME}?showuser=${id}`;

  test('shows a profile', async () => {
    const id = 9000548;
    await open(<ProfileScreen />, { id: String(id) }, { [profilePage(id)]: 'profile/moderator.html' });
    expect(await screen.findByText('31,238')).toBeOnTheScreen();
    expect(screen.getByText('XfhcjtoZZ.Tj · Moderators')).toBeOnTheScreen();
    expect(screen.getByText('87 posts')).toBeOnTheScreen();
    expect(screen.getByText('Offline')).toBeOnTheScreen();
  });

  test('shows the not-found state', async () => {
    await open(<ProfileScreen />, { id: '1' }, { [profilePage(1)]: 'profile/invalid.html' });
    expect(await screen.findByText('This profile could not be found.')).toBeOnTheScreen();
    expect(site.requested).toHaveLength(1);
  });
});
