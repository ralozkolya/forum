import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { fetchForum, fetchTopic } from '@/api';
import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import ForumScreen from '@/app/forum/[id]';
import TopicScreen from '@/app/topic/[id]';
import { HomeDrawer } from '@/components/HomeDrawer';
import { SubscriptionsPreload } from '@/components/SubscriptionsPreload';
import { useSessionEndedNotice } from '@/hooks/useSessionEndedNotice';
import { signInAndReload, signOutAndReload } from '@/lib/auth';
import {
  queryClient as sharedClient,
  retryFailedQueries,
  SUBSCRIPTIONS_KEY,
} from '@/lib/queryClient';
import { snackbarMessage } from '@/lib/store';
import { buildForumPage, buildPost, buildTopic, buildTopicPage } from '@/lib/testing/builders';
import { guestHome, installForumAccount, MEMBER } from '@/lib/testing/forumAccount';
import { menuItems, pressMenuButton } from '@/lib/testing/menu';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { TOPIC_ID } from '@/lib/testing/moderationSite';
import { renderWithProviders } from '@/lib/testing/render';
import {
  alreadySubscribedPage,
  installSubscriptionsSite,
  noSectionsPage,
  noSubscriptionsPage,
  OLD_TOPIC,
  OTHER_SECTION,
  READ_SECTION,
  READ_TOPIC,
  REFUSAL,
  SECTION_ID,
  SECTIONS_URL,
  sectionsPage,
  subscriptionRefusedPage,
  SUBSCRIPTIONS_URL,
  subscriptionsPage,
  TRACK_LINK,
  TRACK_SECTION_LINK,
  UNREAD_SECTION,
  UNREAD_TOPIC,
  UNSUBSCRIBE_URL,
  untrackSectionLink,
} from '@/lib/testing/subscriptionsSite';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const LOAD_FAILED = 'The subscriptions could not be loaded.';
const LIST = [`POST ${SUBSCRIPTIONS_URL}`, `GET ${SECTIONS_URL}`];
const MINUTE = 60_000;
const OFFLINE = new Error('Network request failed');

const realFetch = globalThis.fetch;
let site: ReturnType<typeof installSubscriptionsSite>;
let client: QueryClient;

const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));
const cached = () => client.getQueryCache().findAll({ queryKey: [SUBSCRIPTIONS_KEY, MEMBER.id] });
// What a query brings is only rendered with the next timers.
const isIdle = async () => {
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
};

function hold() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

function TakeClient() {
  const queryClient = useQueryClient();
  useEffect(() => {
    client = queryClient;
  }, [queryClient]);
  return null;
}

/** The app as it is at launch: the preload at its root and the home screen. */
const launch = () =>
  renderWithProviders(
    <>
      <TakeClient />
      <SubscriptionsPreload />
      <HomeDrawer>{null}</HomeDrawer>
    </>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await signIn(MEMBER);
  snackbarMessage.set(null);
  setRouteParams({});
  setScreenFocused(true);
  site = installSubscriptionsSite();
});
afterEach(() => {
  jest.restoreAllMocks();
  globalThis.fetch = realFetch;
});

const hidden = { includeHiddenElements: true };
const drawer = () => within(screen.getByTestId('home-drawer', hidden));
const inDrawer = (text: string) => drawer().queryByText(text, hidden);
const openDrawer = () => fireEvent.press(screen.getByLabelText('Open menu', hidden));
const closeDrawer = () => fireEvent.press(drawer().getByText('Settings', hidden));

const SUBSCRIBE = 'Subscribe';
const UNSUBSCRIBE = 'Unsubscribe';
const says = (text: string) => screen.findByText(text);
const openMenu = () => pressMenuButton('More options');
// The icon in front of the title counts as a part of the item's name.
const menuItem = (title: string) =>
  menuItems().find((item) => within(item).queryByText(title, hidden) !== null)!;
const press = (name: string) => fireEvent.press(menuItem(name));

describe('the preload', () => {
  test('asks for a member’s list once, without the drawer', async () => {
    await launch();
    await isIdle();
    expect(site.log()).toEqual(LIST);
    expect(inDrawer(UNREAD_TOPIC.title)).not.toBeNull();
  });

  test('waits until the app knows who is signed in', async () => {
    await signIn(null);
    await launch();
    expect(site.requests).toEqual([]);
    await act(() => memberSession.set(MEMBER));
    await isIdle();
    expect(site.log()).toEqual(LIST);
  });

  test('asks nothing for a guest, whose drawer has no list', async () => {
    await signIn(null);
    await launch();
    await openDrawer();
    expect(inDrawer('Sign in')).not.toBeNull();
    expect(inDrawer('Subscriptions')).toBeNull();
    expect(site.requests).toEqual([]);
  });

  test('fails silently, and is not repeated by itself', async () => {
    site.list = OFFLINE;
    await launch();
    await isIdle();
    expect(snackbarMessage.get()).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
    await act(() => retryFailedQueries(client));
    expect(site.lists()).toBe(1);
  });

  test('is repeated once a browser check has been passed', async () => {
    site.challenge = () => true;
    await launch();
    await isIdle();
    site.challenge = null;
    await act(() => retryFailedQueries(client));
    expect(inDrawer(UNREAD_TOPIC.title)).not.toBeNull();
    expect(site.lists()).toBe(2);
  });

  test('follows a sign-in once, and signing out drops the list', async () => {
    await signIn(null);
    installForumAccount('secret');
    site = installSubscriptionsSite(globalThis.fetch);
    await launch();
    await act(async () => {
      const credentials = { username: MEMBER.name, password: 'secret' };
      const { signal } = new AbortController();
      expect(await signInAndReload(client, credentials, signal)).toEqual({ kind: 'signedIn' });
    });
    await isIdle();
    expect(site.lists()).toBe(1);
    expect(inDrawer(UNREAD_TOPIC.title)).not.toBeNull();

    await act(() => signOutAndReload(client));
    expect(memberSession.store.get()).toBeNull();
    expect(cached()).toEqual([]);
    expect(site.lists()).toBe(1);
  });
});

test('nothing is kept when the forum ends the session', async () => {
  const Notice = () => {
    useSessionEndedNotice();
    return null;
  };
  await renderWithProviders(<Notice />);
  sharedClient.setQueryData([SUBSCRIPTIONS_KEY, MEMBER.id], 'kept');
  await act(() => memberSession.observe()(guestHome()));
  expect(sharedClient.getQueryCache().findAll({ queryKey: [SUBSCRIPTIONS_KEY] })).toEqual([]);
});

describe('the drawer', () => {
  test('opens with a recent list as it is, and replaces an old one', async () => {
    await launch();
    await isIdle();
    await openDrawer();
    await isIdle();
    expect(site.lists()).toBe(1);

    await closeDrawer();
    const later = Date.now() + MINUTE + 1;
    jest.spyOn(Date, 'now').mockReturnValue(later);
    await isIdle();
    expect(site.lists()).toBe(1);
    site.list = noSubscriptionsPage();
    site.sections = noSectionsPage();
    await openDrawer();
    await waitFor(() => expect(inDrawer('No subscriptions.')).not.toBeNull());
    expect(site.lists()).toBe(2);
  });

  test.each([
    ['topics', () => (site.sections = noSectionsPage()), READ_TOPIC.title],
    ['sections', () => (site.list = noSubscriptionsPage()), READ_SECTION.name],
  ])('is not empty with only %s', async (_, prepare, shown) => {
    prepare();
    await launch();
    await isIdle();
    expect(inDrawer(shown)).not.toBeNull();
    expect(inDrawer('No subscriptions.')).toBeNull();
  });

  test('shows neither list when one of them fails', async () => {
    site.sections = OFFLINE;
    await launch();
    await isIdle();
    expect(inDrawer(LOAD_FAILED)).not.toBeNull();
    expect(inDrawer(UNREAD_TOPIC.title)).toBeNull();
  });

  test('shows that the list is loading, and does not ask twice', async () => {
    const release = hold();
    await launch();
    await openDrawer();
    expect(drawer().getByLabelText('Loading', hidden)).toBeTruthy();
    await release();
    await isIdle();
    expect(drawer().queryByLabelText('Loading', hidden)).toBeNull();
    expect(inDrawer(READ_TOPIC.title)).not.toBeNull();
    expect(site.lists()).toBe(1);
  });

  test('asks again after a failure, tells of another one and offers to retry', async () => {
    site.list = OFFLINE;
    await launch();
    await isIdle();
    expect(inDrawer(LOAD_FAILED)).not.toBeNull();
    await openDrawer();
    await waitFor(() => expect(site.lists()).toBe(2));
    await waitFor(() => expect(inDrawer(LOAD_FAILED)).not.toBeNull());
    site.list = subscriptionsPage();
    await fireEvent.press(drawer().getByText('Retry', hidden));
    await waitFor(() => expect(inDrawer(UNREAD_TOPIC.title)).not.toBeNull());
    expect(inDrawer(LOAD_FAILED)).toBeNull();
    expect(site.lists()).toBe(3);
  });

  test('has the sections before the topics, each told as what it is', async () => {
    await launch();
    await isIdle();
    const rows = drawer().getAllByLabelText(/, (?:Section|Topic)\b/, hidden);
    expect(rows.map(({ props }) => props.accessibilityLabel)).toEqual([
      `${UNREAD_SECTION.name}, Section, New posts`,
      `${READ_SECTION.name}, Section`,
      `${OTHER_SECTION.name}, Section`,
      `${UNREAD_TOPIC.title}, Topic, New posts`,
      `${READ_TOPIC.title}, Topic`,
      `${OLD_TOPIC.title}, Topic`,
    ]);
    // The first text of a row is its icon.
    const icons = rows.map((row) => String(within(row).getAllByText(/./, hidden)[0].props.children));
    expect(new Set(icons.slice(0, 3)).size).toBe(1);
    expect(new Set(icons.slice(3)).size).toBe(1);
    expect(icons[0]).not.toBe(icons[3]);
  });

  test('marks new posts with a bold name, and in a topic with a button too', async () => {
    await launch();
    await isIdle();
    const isBold = (name: string) =>
      StyleSheet.flatten(drawer().getByText(name, hidden).props.style).fontWeight === 'bold';
    expect([UNREAD_SECTION.name, READ_SECTION.name].map(isBold)).toEqual([true, false]);
    expect(isBold(UNREAD_TOPIC.title)).toBe(true);
    expect(drawer().getAllByLabelText('First unread post', hidden)).toHaveLength(1);
  });

  test.each([
    [
      'topic',
      UNREAD_TOPIC.title,
      '/topic/[id]',
      { id: String(UNREAD_TOPIC.id), title: UNREAD_TOPIC.title },
    ],
    [
      'section',
      UNREAD_SECTION.name,
      '/forum/[id]',
      { id: String(UNREAD_SECTION.id), name: UNREAD_SECTION.name },
    ],
  ])('closes when a %s is opened', async (_, name, pathname, params) => {
    await launch();
    await isIdle();
    await openDrawer();
    await fireEvent.press(drawer().getByText(name, hidden));
    expect(router.push).toHaveBeenCalledWith({ pathname, params });
    // Only a closed drawer asks for an old list when it is opened.
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + MINUTE + 1);
    await openDrawer();
    await waitFor(() => expect(site.lists()).toBe(2));
  });

  test('opens the last page when the first unread post is not found', async () => {
    await launch();
    await isIdle();
    await fireEvent.press(drawer().getByLabelText('First unread post', hidden));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/topic/[id]',
        params: { id: String(UNREAD_TOPIC.id), title: UNREAD_TOPIC.title, offset: '975' },
      }),
    );
  });
});

describe('the menu of a topic', () => {
  async function openTopic(id = TOPIC_ID, trackUrl: string | null = TRACK_LINK) {
    jest.mocked(fetchTopic).mockResolvedValue({ ...buildTopicPage([buildPost()]), trackUrl });
    setRouteParams({ id: String(id) });
    await renderWithProviders(
      <>
        <TakeClient />
        <SubscriptionsPreload />
        <TopicScreen />
      </>,
    );
    await screen.findByTestId('post-list');
  }

  test('subscribes, says so and loads the list again', async () => {
    await openTopic();
    await isIdle();
    await openMenu();
    site.list = subscriptionsPage().replaceAll(String(OLD_TOPIC.id), String(TOPIC_ID));
    await press(SUBSCRIBE);
    await says('Subscribed. The forum will email you about new posts.');
    await isIdle();
    expect(site.log()).toEqual([...LIST, `GET ${TRACK_LINK}`, ...LIST]);
    await openMenu();
    expect(menuItem(UNSUBSCRIBE)).toBeEnabled();
    expect(site.lists()).toBe(2);
  });

  test('unsubscribes, and takes the topic off the list without a request', async () => {
    await openTopic(OLD_TOPIC.id);
    await isIdle();
    await openMenu();
    await press(UNSUBSCRIBE);
    await says('Unsubscribed.');
    await openMenu();
    expect(menuItem(SUBSCRIBE)).toBeEnabled();
    expect(site.log()).toEqual([...LIST, `POST ${UNSUBSCRIBE_URL}`]);
    expect(site.requests[2].body).toContain(`id-${OLD_TOPIC.subscriptionId}=yes`);
  });

  test('uses the preloaded list, however old', async () => {
    await openTopic(OLD_TOPIC.id);
    await isIdle();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + MINUTE + 1);
    await openMenu();
    expect(menuItem(UNSUBSCRIBE)).toBeEnabled();
    await isIdle();
    expect(site.lists()).toBe(1);
  });

  test('waits for the list', async () => {
    const release = hold();
    await openTopic(OLD_TOPIC.id);
    await openMenu();
    expect(menuItem(SUBSCRIBE)).toBeDisabled();
    await release();
    await waitFor(() => expect(menuItem(UNSUBSCRIBE)).toBeEnabled());
    expect(site.lists()).toBe(1);
  });

  test('asks again for a list that failed, and does without it', async () => {
    site.list = OFFLINE;
    await openTopic();
    await isIdle();
    await openMenu();
    await waitFor(() => expect(menuItem(SUBSCRIBE)).toBeEnabled());
    expect(site.lists()).toBe(2);
  });

  test('tells when the topic was on the list already, and loads the list again', async () => {
    site.track = alreadySubscribedPage();
    await openTopic();
    await isIdle();
    await openMenu();
    await press(SUBSCRIBE);
    await says('You are already subscribed to this topic.');
    await waitFor(() => expect(site.lists()).toBe(2));
    await isIdle();
  });

  test('sends one request while the first is under way', async () => {
    await openTopic();
    await isIdle();
    await openMenu();
    const release = hold();
    await press(SUBSCRIBE);
    await openMenu();
    expect(menuItem(SUBSCRIBE)).toBeDisabled();
    await release();
    await isIdle();
    expect(site.log()).toEqual([...LIST, `GET ${TRACK_LINK}`, ...LIST]);
  });

  test.each([
    ['Subscribe', TOPIC_ID, 'Could not subscribe. Try again.'],
    ['Unsubscribe', OLD_TOPIC.id, 'Could not unsubscribe. Try again.'],
  ])('%s tells of a failure, with what the forum says', async (name, id, message) => {
    await openTopic(id);
    await isIdle();
    site.track = site.unsubscribe = OFFLINE;
    await openMenu();
    await press(name);
    await says(message);
    site.track = site.unsubscribe = subscriptionRefusedPage();
    await openMenu();
    await press(name);
    await says(`${message}\n${REFUSAL}`);
    expect(site.lists()).toBe(1);
  });

  test('a browser check opens the check', async () => {
    await openTopic();
    await isIdle();
    site.challenge = () => true;
    await openMenu();
    await press(SUBSCRIBE);
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: 'https://forum.ge/' },
      }),
    );
  });

  test.each([
    ['for a guest', null, TRACK_LINK],
    ['without the link', MEMBER, null],
  ])('has no such item %s', async (_, member, trackUrl) => {
    await signIn(member);
    await openTopic(TOPIC_ID, trackUrl);
    await openMenu();
    expect(menuItems()).toHaveLength(3);
    expect(screen.queryByText(/subscribe/i, hidden)).toBeNull();
  });
});

describe('the menu of a section', () => {
  async function openSection(id = SECTION_ID, trackUrl: string | null = TRACK_SECTION_LINK) {
    jest.mocked(fetchForum).mockResolvedValue({ ...buildForumPage([buildTopic()]), trackUrl });
    setRouteParams({ id: String(id) });
    await renderWithProviders(
      <>
        <TakeClient />
        <SubscriptionsPreload />
        <ForumScreen />
      </>,
    );
    await screen.findByTestId('topic-list');
    await isIdle();
    await openMenu();
  }

  test('subscribes, says so and loads the list again', async () => {
    await openSection();
    site.sections = sectionsPage().replaceAll(
      `f=${OTHER_SECTION.id}'`,
      `f=${SECTION_ID}'`,
    );
    await press(SUBSCRIBE);
    await says('Subscribed to the section. The forum will email you about new topics.');
    await isIdle();
    expect(site.log()).toEqual([...LIST, `GET ${TRACK_SECTION_LINK}`, ...LIST]);
    await openMenu();
    expect(menuItem(UNSUBSCRIBE)).toBeEnabled();
  });

  test('unsubscribes, and takes the section off the list without a request', async () => {
    await openSection(READ_SECTION.id);
    await press(UNSUBSCRIBE);
    await says('Unsubscribed.');
    await openMenu();
    expect(menuItem(SUBSCRIBE)).toBeEnabled();
    expect(site.log()).toEqual([...LIST, `GET ${untrackSectionLink(READ_SECTION.id)}`]);
  });

  test('tells when the section was on the list already, and loads the list again', async () => {
    site.track = alreadySubscribedPage();
    await openSection();
    await press(SUBSCRIBE);
    await says('You are already subscribed to this section.');
    await waitFor(() => expect(site.lists()).toBe(2));
    await isIdle();
  });

  test.each([
    [SUBSCRIBE, SECTION_ID, 'Could not subscribe. Try again.'],
    [UNSUBSCRIBE, READ_SECTION.id, 'Could not unsubscribe. Try again.'],
  ])('%s tells of a failure, with what the forum says', async (name, id, message) => {
    site.track = site.unsubscribeSection = subscriptionRefusedPage();
    await openSection(id);
    await press(name);
    await says(`${message}\n${REFUSAL}`);
    expect(site.lists()).toBe(1);
  });

  test('does not take a topic of the same number for the section', async () => {
    site.list = subscriptionsPage().replaceAll(String(OLD_TOPIC.id), String(SECTION_ID));
    await openSection();
    expect(menuItem(SUBSCRIBE)).toBeEnabled();
  });

  test.each([
    ['for a guest', null, TRACK_SECTION_LINK],
    ['without the link', MEMBER, null],
  ])('has no such item %s', async (_, member, trackUrl) => {
    await signIn(member);
    await openSection(SECTION_ID, trackUrl);
    expect(menuItems()).toHaveLength(2);
    expect(screen.queryByText(/subscribe/i, hidden)).toBeNull();
  });
});
