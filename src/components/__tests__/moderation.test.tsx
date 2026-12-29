import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import IgnoredMembersScreen from '@/app/ignored';
import ReportScreen from '@/app/report';
import TopicScreen from '@/app/topic/[id]';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { MEMBER } from '@/lib/testing/forumAccount';
import { renderAllRows } from '@/lib/testing/list';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { BROWSER_USER_AGENT } from '@/lib/testing/mockWebView';
import {
  AUTHOR,
  errorPage,
  installModerationSite,
  LIST_URL,
  REPORT_URL,
  toggleUrl,
  TOPIC_ID,
} from '@/lib/testing/moderationSite';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const HIDDEN = 'You are ignoring this member. Tap to show their posts on this page.';
const CONFIRM_TITLE = 'Ignore this member?';
const IGNORE_FAILURE = 'The change could not be saved. Try again.';
const REPORT_FAILURE = 'The report could not be sent. Try again.';
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installModerationSite>;

const button = (name: string) => screen.getByRole('button', { name });
const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));

function hold() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

async function verify(passed = true) {
  await act(async () => setScreenFocused(false));
  if (passed) await browserSession.set(BROWSER_USER_AGENT);
  await act(async () => setScreenFocused(true));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await signIn(MEMBER);
  snackbarMessage.set(null);
  setScreenFocused(true);
  site = installModerationSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('Post menu', () => {
  async function openTopic() {
    setRouteParams({ id: String(TOPIC_ID) });
    await renderWithProviders(<TopicScreen />, { staleTime: 60_000 });
    await screen.findByTestId('post-list');
    await renderAllRows('post-list');
  }
  // The menu counts as hidden while it is measured.
  const hidden = { includeHiddenElements: true };
  const entry = (title: string) => screen.queryByText(title, hidden);
  async function openMenu(number: number) {
    // A press in the same tick as a change of the list is lost.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
    await fireEvent.press(button(`Actions for post ${number}`));
    await screen.findByText('Share', hidden);
  }
  async function choose(title: string) {
    await fireEvent.press(screen.getByText(title, hidden));
  }

  async function ignoreFirstAuthor() {
    await openMenu(1);
    await choose('Ignore');
    await fireEvent.press(button('Ignore'));
  }

  test('offers both to a member, after the profile', async () => {
    await openTopic();
    await openMenu(1);
    const titles = screen
      .getAllByText(/^(Profile|Ignore|Report|Open in browser|Share)$/, hidden)
      .map((element) => element.props.children);
    expect(titles).toEqual(['Profile', 'Ignore', 'Report', 'Open in browser', 'Share']);
  });

  test('offers neither after signing out', async () => {
    await openTopic();
    await act(() => signIn(null));
    await openMenu(1);
    expect(entry('Profile')).not.toBeNull();
    expect(entry('Ignore')).toBeNull();
    expect(entry('Report')).toBeNull();
  });

  test('does not offer to ignore oneself', async () => {
    // The pages tell whose session it is, so the post has to be this member's.
    const fake = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const response = await fake(url, init);
      const html = (await response.text()).replaceAll(String(AUTHOR.id), String(MEMBER.id));
      return { ...response, text: async () => html };
    }) as typeof fetch;
    await openTopic();
    await openMenu(1);
    expect(entry('Report')).not.toBeNull();
    expect(entry('Ignore')).toBeNull();
  });

  test('needs the links of the page', async () => {
    const fake = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const response = await fake(url, init);
      const html = (await response.text()).replace(/act=(ignore|report)/g, 'act=x');
      return { ...response, text: async () => html };
    }) as typeof fetch;
    await openTopic();
    await openMenu(1);
    expect(entry('Ignore')).toBeNull();
    expect(entry('Report')).toBeNull();
  });

  test('ignores after a confirmation, and the posts are hidden until they are asked for', async () => {
    await openTopic();
    expect(screen.queryByText(HIDDEN)).toBeNull();
    await openMenu(1);
    await choose('Ignore');
    expect(screen.getByText(CONFIRM_TITLE)).toBeOnTheScreen();
    expect(screen.getByText(/^Posts by user592 will be hidden/)).toBeOnTheScreen();
    expect(site.toggles()).toEqual([]);
    await fireEvent.press(button('Ignore'));

    expect(await screen.findByText('user592 is now ignored.')).toBeOnTheScreen();
    expect(site.toggles().map(({ url }) => url)).toEqual([toggleUrl(AUTHOR.id)]);
    const stubs = await screen.findAllByRole('button', { name: HIDDEN });
    expect(stubs).toHaveLength(3);
    expect(screen.queryByText(AUTHOR.name)).toBeNull();

    await fireEvent.press(stubs[0]);
    expect(screen.queryByText(HIDDEN)).toBeNull();
    expect(screen.getAllByText(AUTHOR.name).length).toBeGreaterThan(0);
    await openMenu(1);
    expect(entry('Ignore')).toBeNull();
    await choose('Stop ignoring');
    expect(await screen.findByText('user592 is no longer ignored.')).toBeOnTheScreen();
    expect(site.ignored).toEqual([]);
    await openMenu(1);
    expect(entry('Ignore')).not.toBeNull();
  });

  test('changes nothing when the confirmation is cancelled', async () => {
    await openTopic();
    await openMenu(1);
    await choose('Ignore');
    await fireEvent.press(button('Cancel'));
    expect(screen.queryByText(CONFIRM_TITLE)).toBeNull();
    expect(site.requests).toHaveLength(1);
  });

  test('says when it could not be saved', async () => {
    site.savesChanges = false;
    await openTopic();
    await ignoreFirstAuthor();
    expect(await screen.findByText(IGNORE_FAILURE)).toBeOnTheScreen();
    expect(screen.queryByText(HIDDEN)).toBeNull();
  });

  test('a browser check is passed first, then the member is ignored once', async () => {
    await openTopic();
    site.challenge = ({ url }) => url === toggleUrl(AUTHOR.id);
    await ignoreFirstAuthor();
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({ pathname: '/verify', params: { url: LIST_URL } }),
    );
    site.challenge = null;
    await verify();
    expect(await screen.findByText('user592 is now ignored.')).toBeOnTheScreen();
    expect(site.ignored).toEqual([AUTHOR.id]);
  });

  test('a browser check that is given up leaves everything as it was', async () => {
    await openTopic();
    site.challenge = ({ url }) => url === toggleUrl(AUTHOR.id);
    await ignoreFirstAuthor();
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    const count = site.requests.length;
    await verify(false);
    expect(site.requests).toHaveLength(count);
  });

  test('opens the report screen for the post', async () => {
    await openTopic();
    await openMenu(2);
    await choose('Report');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/report',
      params: { url: REPORT_URL, author: 'user763', number: '2' },
    });
  });
});

describe('Ignored members', () => {
  const stop = (name: string) => button(`Stop ignoring: ${name}`);

  test('lists them and stops ignoring one', async () => {
    site.ignored = [AUTHOR.id, 9000001];
    await renderWithProviders(<IgnoredMembersScreen />, { staleTime: 60_000 });
    expect(await screen.findByText('user1')).toBeOnTheScreen();
    expect(screen.getAllByText('Joined: Apr 27, 2012 · 4.1K posts')).toHaveLength(2);
    await fireEvent.press(screen.getByText('user1'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/user/[id]',
      params: { id: '9000001', name: 'user1' },
    });

    const release = hold();
    await fireEvent.press(stop(AUTHOR.name));
    expect(stop('user1')).toBeDisabled();
    await release();
    expect(await screen.findByText('user592 is no longer ignored.')).toBeOnTheScreen();
    expect(screen.queryByText(AUTHOR.name)).toBeNull();
    expect(site.ignored).toEqual([9000001]);
  });

  test('can be empty, in Georgian too', async () => {
    await settings.set('language', 'ka');
    await renderWithProviders(<IgnoredMembersScreen />);
    expect(await screen.findByText('არავის აიგნორებთ.')).toBeOnTheScreen();
    expect(screen.getByTestId('header-title')).toHaveTextContent('იგნორირებული მომხმარებლები');
  });

  test('offers the browser check', async () => {
    site.challenge = () => true;
    await renderWithProviders(<IgnoredMembersScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Verify' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/verify', params: { url: LIST_URL } });
  });
});

describe('Report', () => {
  async function open() {
    setRouteParams({ url: REPORT_URL, author: 'user763', number: '2' });
    await renderWithProviders(<ReportScreen />);
    await screen.findByTestId('report-message');
  }
  const input = () => screen.getByTestId('report-message');
  const write = (text: string) => fireEvent.changeText(input(), text);
  const bodies = () => site.reports().map(({ body }) => body);

  test('names the post and needs a message', async () => {
    await open();
    expect(screen.getByText('user763 · #2')).toBeOnTheScreen();
    expect(button('Send')).toBeDisabled();
    await write('  \n ');
    expect(button('Send')).toBeDisabled();
    await write('spam');
    expect(button('Send')).toBeEnabled();
    expect(site.reports()).toEqual([]);
  });

  test('is sent once and goes back', async () => {
    await open();
    await write(' spam ');
    const release = hold();
    const send = button('Send');
    await act(async () => {
      void fireEvent.press(send);
      void fireEvent.press(send);
    });
    expect(button('Send')).toBeDisabled();
    expect(router.back).not.toHaveBeenCalled();
    await release();
    expect(await screen.findByText('The report was sent.')).toBeOnTheScreen();
    expect(bodies()).toEqual(['message=spam']);
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('keeps the text when sending fails', async () => {
    site.reportAnswer = { html: errorPage('შეცდომა') };
    await open();
    await write('spam');
    await fireEvent.press(button('Send'));
    expect(await screen.findByText(REPORT_FAILURE)).toBeOnTheScreen();
    expect(input().props.value).toBe('spam');
    expect(button('Send')).toBeEnabled();
    expect(router.back).not.toHaveBeenCalled();
  });

  test('is not sent again by itself after a browser check', async () => {
    await open();
    site.challenge = ({ method }) => method === 'POST';
    await write('spam');
    await fireEvent.press(button('Send'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({ pathname: '/verify', params: { url: REPORT_URL } }),
    );
    site.challenge = null;
    await verify();
    expect(bodies()).toHaveLength(1);
    expect(input().props.value).toBe('spam');
    await fireEvent.press(button('Send'));
    expect(await screen.findByText('The report was sent.')).toBeOnTheScreen();
    expect(bodies()).toHaveLength(2);
  });
});

test('guests see neither screen, and nothing is requested', async () => {
  await signIn(null);
  setRouteParams({ url: REPORT_URL });
  await renderWithProviders(
    <>
      <IgnoredMembersScreen />
      <ReportScreen />
    </>,
  );
  expect(screen.getAllByText('This page is not open to guests.')).toHaveLength(2);
  expect(site.requests).toEqual([]);
});
