import {
  focusManager,
  onlineManager,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { fetchProfile, fetchTopic } from '@/api';
import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import MessagesScreen from '@/app/messages';
import ComposeMessageScreen from '@/app/messages/compose';
import MessageScreen from '@/app/messages/message';
import TopicScreen from '@/app/topic/[id]';
import ProfileScreen from '@/app/user/[id]';
import { HomeDrawer } from '@/components/HomeDrawer';
import { PostBody } from '@/components/body/PostBody';
import { useSessionEndedNotice } from '@/hooks/useSessionEndedNotice';
import { signOutAndReload } from '@/lib/auth';
import { clearDrafts } from '@/lib/drafts';
import { MESSAGES_KEY, queryClient as sharedClient, retryFailedQueries } from '@/lib/queryClient';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { buildPost, buildProfile, buildTopicPage } from '@/lib/testing/builders';
import { guestHome, installForumAccount, MEMBER } from '@/lib/testing/forumAccount';
import { pressMenuButton } from '@/lib/testing/menu';
import {
  DELETE_LINK,
  emptyFolderPage,
  INBOX_URL,
  installMessagesSite,
  messageLink,
  messagePage,
  NEW_LINK,
  pagedInbox,
  refusedPage,
  REPLY_MESSAGE_LINK,
  SENT_MESSAGE_ID,
  SENT_URL,
  TO_AUTHOR_LINK,
  UNKNOWN_MEMBER,
} from '@/lib/testing/messagesSite';
import { pressBack, setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { AUTHOR } from '@/lib/testing/moderationSite';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const FAILED = 'The message could not be sent. Your text is kept. Try again.';
const UNSURE =
  'The forum did not confirm the message. Check your sent messages before you send it again.';
const DISCARD_TITLE = 'Delete what you have written?';
const DELETE_TITLE = 'Delete this message?';

const realFetch = globalThis.fetch;
let site: ReturnType<typeof installMessagesSite>;
let client: QueryClient;

const button = (name: string) => screen.getByRole('button', { name });
const isOffered = (name: string) => screen.queryByRole('button', { name }) !== null;
// A menu counts as hidden while it is measured.
const menuTitles = () => screen.queryAllByTestId('menu-item-title', { includeHiddenElements: true });
const menuItem = (title: string) => menuTitles().find(({ props }) => props.children === title);
const pressMenuItem = (title: string) => fireEvent.press(menuItem(title)!);
const signIn = (member: typeof MEMBER | null) =>
  memberSession.transition(() => memberSession.set(member));
const back = () => act(async () => pressBack());
const opened = (pathname: string, link: string) =>
  expect(router.push).toHaveBeenLastCalledWith({ pathname, params: { link } });

function hold() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

// The list stays mounted underneath a message, as in the root stack.
function App() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  const queryClient = useQueryClient();
  useEffect(() => {
    client = queryClient;
  }, [queryClient]);
  return (
    <>
      <MessagesScreen />
      {link ? <MessageScreen /> : null}
    </>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  clearDrafts();
  await browserSession.clear();
  await signIn(MEMBER);
  memberSession.newMessages.set(0);
  snackbarMessage.set(null);
  setRouteParams({});
  setScreenFocused(true);
  site = installMessagesSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the keyboard opens for the first empty field', () => {
  test.each([
    ['a new message', NEW_LINK, 'message-recipient'],
    ['a message to a member', TO_AUTHOR_LINK, 'message-subject'],
    ['a reply', REPLY_MESSAGE_LINK, 'posting-text'],
  ])('of %s', async (_, link, name) => {
    setRouteParams({ link });
    await renderWithProviders(<ComposeMessageScreen />);
    await screen.findByTestId('posting-text');
    const fields = ['message-recipient', 'message-subject', 'posting-text'];
    expect(fields.filter((id) => screen.getByTestId(id).props.autoFocus)).toEqual([name]);
    expect(screen.queryByRole('button', { name: 'Attach a file' })).toBeNull();
  });
});

describe('the drawer', () => {
  const hidden = { includeHiddenElements: true };
  const item = (name: string) => screen.queryByRole('button', { name, ...hidden });
  const open = () => renderWithProviders(<HomeDrawer>{null}</HomeDrawer>);

  test('opens the messages', async () => {
    await open();
    await fireEvent.press(item('Private messages')!);
    expect(router.push).toHaveBeenCalledWith('/messages');
    expect(site.requests).toEqual([]);
  });

  test('shows how many are new, without a request', async () => {
    await open();
    await act(() => memberSession.newMessages.set(3));
    expect(item('Private messages, 3 unread')).not.toBeNull();
    expect(screen.getByText('3', hidden)).toBeTruthy();
    await act(() => memberSession.newMessages.set(0));
    expect(item('Private messages')).not.toBeNull();
    expect(screen.queryByText('0', hidden)).toBeNull();
    expect(site.requests).toEqual([]);
  });

  test('has no messages for guests', async () => {
    await signIn(null);
    await open();
    expect(item('Private messages')).toBeNull();
  });
});

describe('the list', () => {
  const unreadMarks = () => screen.queryAllByLabelText('Unread');

  async function open() {
    await renderWithProviders(<App />, { retry: 3 });
    await screen.findByTestId('messages');
  }

  test('shows received messages and marks the unread ones', async () => {
    await open();
    expect(screen.getByText('მოკლე სათაური')).toBeOnTheScreen();
    expect(screen.getByText('Re:მოკლე & სხვა')).toBeOnTheScreen();
    expect(screen.getByText(/^user763 · /)).toBeOnTheScreen();
    expect(unreadMarks()).toHaveLength(2);
    expect(site.log()).toEqual([`GET ${INBOX_URL}`]);
    await fireEvent.press(screen.getByText('მოკლე სათაური'));
    opened('/messages/message', messageLink());
    await fireEvent.press(button('New message'));
    opened('/messages/compose', NEW_LINK);
    expect(site.requests).toHaveLength(1);
  });

  test('changes to the sent messages and back', async () => {
    await open();
    await fireEvent.press(screen.getByText('Sent'));
    expect(await screen.findAllByText(/^user592/)).not.toHaveLength(0);
    await waitFor(() => expect(screen.queryByText('ძველი წერილი')).toBeNull());
    expect(unreadMarks()).toHaveLength(0);
    await fireEvent.press(screen.getByText('Inbox'));
    expect(await screen.findByText('ძველი წერილი')).toBeOnTheScreen();
    expect(site.log()).toEqual([INBOX_URL, SENT_URL, INBOX_URL].map((url) => `GET ${url}`));
  });

  test('has pages when the forum has', async () => {
    site.pages[INBOX_URL] = pagedInbox(1);
    site.pages[`${INBOX_URL}&st=3`] = pagedInbox(2);
    await open();
    expect(screen.getByText('Page 1 of 3')).toBeOnTheScreen();
    await fireEvent.press(button('Next page'));
    expect(await screen.findByText('Page 2 of 3')).toBeOnTheScreen();
    await waitFor(() =>
      expect(site.log()).toEqual([`GET ${INBOX_URL}`, `GET ${INBOX_URL}&st=3`]),
    );
  });

  test('can be empty', async () => {
    site.pages[INBOX_URL] = emptyFolderPage();
    await open();
    expect(screen.getByText('No messages here.')).toBeOnTheScreen();
  });

  test('is requested again only by a pull', async () => {
    await open();
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
    });
    expect(site.requests).toHaveLength(1);
    site.pages[INBOX_URL] = emptyFolderPage();
    const { refreshControl } = screen.getByTestId('messages').props;
    await act(async () => refreshControl.props.onRefresh());
    expect(await screen.findByText('No messages here.')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(2);
    focusManager.setFocused(undefined);
  });

  test('that fails is only repeated by the button', async () => {
    site.pages[INBOX_URL] = new Error('Network request failed');
    await renderWithProviders(<App />, { retry: 3, retryDelay: 0 });
    await screen.findByText('Could not reach the forum. Check your connection.');
    await act(() => retryFailedQueries(client));
    expect(site.requests).toHaveLength(1);
    site.pages[INBOX_URL] = emptyFolderPage();
    await fireEvent.press(button('Retry'));
    expect(await screen.findByText('No messages here.')).toBeOnTheScreen();
    expect(site.requests).toHaveLength(2);
  });

  test('offers the browser check, not the address', async () => {
    site.challenge = () => true;
    await renderWithProviders(<App />);
    expect(await screen.findByText(/browser check/)).toBeOnTheScreen();
    expect(screen.queryByText('Open in browser')).toBeNull();
  });

  test('is not requested for a guest', async () => {
    await signIn(null);
    await renderWithProviders(<App />);
    expect(screen.queryByTestId('messages')).toBeNull();
    expect(isOffered('New message')).toBe(false);
    expect(site.requests).toEqual([]);
  });

  test('in Georgian', async () => {
    await settings.set('language', 'ka');
    await open();
    expect(screen.getByTestId('header-title')).toHaveTextContent('პირადი შეტყობინებები');
    expect(screen.queryAllByLabelText('წაუკითხავი')).toHaveLength(2);
  });

  describe('and a message', () => {
    const message = () => within(screen.getByTestId('message'));

    async function openMessage(link = messageLink()) {
      await act(() => setRouteParams({ link }));
      await screen.findByTestId('message');
    }
    async function openDeletion() {
      await pressMenuButton('More options');
      await pressMenuItem('Delete');
      expect(screen.getByText(DELETE_TITLE)).toBeOnTheScreen();
    }

    test('shows it and who wrote it', async () => {
      await open();
      await openMessage();
      expect(message().getByText('მოკლე სათაური')).toBeOnTheScreen();
      expect(message().getByText(`From: ${AUTHOR.name}`)).toBeOnTheScreen();
      expect(message().getByText('Registered')).toBeOnTheScreen();
      expect(message().getByText(/ტექსტი/)).toBeOnTheScreen();
    });

    test('opening it takes the mark away, also from the drawer, without loading the list', async () => {
      await open();
      expect(memberSession.newMessages.get()).toBe(2);
      await openMessage();
      expect(unreadMarks()).toHaveLength(1);
      expect(memberSession.newMessages.get()).toBe(0);
      expect(site.log()).toEqual([`GET ${INBOX_URL}`, `GET ${messageLink()}`]);
    });

    test('one that did not open stays unread', async () => {
      site.pages[messageLink()] = new Error('Network request failed');
      await open();
      await act(() => setRouteParams({ link: messageLink() }));
      await screen.findByText('Could not reach the forum. Check your connection.');
      expect(unreadMarks()).toHaveLength(2);
    });

    test('leads to the reply form and to the profile', async () => {
      await open();
      await openMessage();
      await fireEvent.press(button('Reply'));
      opened('/messages/compose', REPLY_MESSAGE_LINK);
      await pressMenuButton('More options');
      await pressMenuItem('Profile');
      expect(router.push).toHaveBeenLastCalledWith({
        pathname: '/user/[id]',
        params: { id: String(AUTHOR.id), name: AUTHOR.name },
      });
      expect(site.requests).toHaveLength(2);
    });

    test('a sent one names the recipient, whoever the page shows', async () => {
      const link = messageLink(SENT_MESSAGE_ID, 'sent');
      site.pages[link] = messagePage()
        .replaceAll('970000001', String(SENT_MESSAGE_ID))
        .replaceAll(String(AUTHOR.id), String(MEMBER.id))
        .replaceAll(AUTHOR.name, MEMBER.name);
      await open();
      await fireEvent.press(screen.getByText('Sent'));
      await waitFor(() => expect(screen.queryByText('ძველი წერილი')).toBeNull());
      await openMessage(link);
      expect(message().getByText(`To: ${AUTHOR.name}`)).toBeOnTheScreen();
      // It would be a reply to oneself.
      expect(isOffered('Reply')).toBe(false);
    });

    test('is deleted only when confirmed, and leaves the list', async () => {
      await open();
      await openMessage();
      await openDeletion();
      await fireEvent.press(button('Cancel'));
      expect(screen.queryByText(DELETE_TITLE)).toBeNull();
      expect(site.deletions()).toEqual([]);

      await openDeletion();
      const release = hold();
      const confirm = button('Delete');
      await act(async () => {
        void fireEvent.press(confirm);
        void fireEvent.press(confirm);
      });
      await release();
      expect(await screen.findByText('The message was deleted.')).toBeOnTheScreen();
      expect(router.back).toHaveBeenCalledTimes(1);
      await act(() => setRouteParams({}));
      expect(screen.queryByText('მოკლე სათაური')).toBeNull();
      expect(screen.getByText('ძველი წერილი')).toBeOnTheScreen();
      expect(site.log()).toEqual(
        [INBOX_URL, messageLink(), DELETE_LINK].map((url) => `GET ${url}`),
      );
    });

    test('stays when the forum refuses to delete it', async () => {
      site.pages[DELETE_LINK] = refusedPage('No such message');
      await open();
      await openMessage();
      await openDeletion();
      await fireEvent.press(button('Delete'));
      expect(await screen.findByText(/could not be deleted[\s\S]*No such message/)).toBeOnTheScreen();
      expect(router.back).not.toHaveBeenCalled();
      expect(site.deletions()).toHaveLength(1);
    });

    test('is not deleted by itself after a browser check', async () => {
      await open();
      await openMessage();
      await openDeletion();
      site.challenge = ({ url }) => url === DELETE_LINK;
      await fireEvent.press(button('Delete'));
      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith({
          pathname: '/verify',
          params: { url: 'https://forum.ge/' },
        }),
      );
      site.challenge = null;
      await act(() => retryFailedQueries(client));
      expect(site.deletions()).toHaveLength(1);
      expect(screen.getByTestId('message')).toBeOnTheScreen();
    });

    test('nothing of it is left after signing out', async () => {
      await open();
      await openMessage();
      const kept = () => client.getQueryCache().findAll({ queryKey: [MESSAGES_KEY] });
      const hasData = () => kept().some(({ state }) => state.data !== undefined);
      expect(hasData()).toBe(true);
      installForumAccount('password', { signedIn: true });
      await act(() => signOutAndReload(client));
      expect(hasData()).toBe(false);
      expect(screen.queryByTestId('message')).toBeNull();
      expect(screen.queryByText('ძველი წერილი')).toBeNull();
      expect(memberSession.newMessages.get()).toBe(0);
    });

    test('nothing is kept of a screen that was left', async () => {
      await open();
      await openMessage();
      await act(() => setRouteParams({}));
      await waitFor(() =>
        expect(client.getQueryCache().findAll({ queryKey: [MESSAGES_KEY, 'message'] })).toEqual([]),
      );
    });
  });
});

describe('writing', () => {
  const field = (id: string) => screen.getByTestId(id);
  const recipient = () => field('message-recipient');
  const subject = () => field('message-subject');
  const text = () => field('posting-text');
  const sent = (name: string) =>
    site.fields().map((fields) => fields.find(([key]) => key === name)?.[1]);

  async function open(link = TO_AUTHOR_LINK, ui = <ComposeMessageScreen />) {
    setRouteParams({ link });
    const view = await renderWithProviders(ui, { retry: 3 });
    await screen.findByTestId('posting-text');
    return view;
  }
  async function write() {
    await fireEvent.changeText(subject(), 'სათაური');
    await fireEvent.changeText(text(), 'გამარჯობა');
  }

  test('to a member has the recipient filled in', async () => {
    await open();
    expect(screen.getByTestId('header-title')).toHaveTextContent('New message');
    expect(recipient().props.value).toBe(AUTHOR.name);
    expect(subject().props.maxLength).toBe(40);
    expect(isOffered('Preview')).toBe(false);
    expect(site.log()).toEqual([`GET ${TO_AUTHOR_LINK}`]);
  });

  test('needs all three fields', async () => {
    await open(NEW_LINK);
    expect(recipient().props.value).toBe('');
    await fireEvent.press(button('Send'));
    expect(screen.getByText('Enter the recipient.')).toBeOnTheScreen();
    await fireEvent.changeText(recipient(), AUTHOR.name);
    await fireEvent.press(button('Send'));
    expect(screen.getByText('Enter a subject.')).toBeOnTheScreen();
    await fireEvent.changeText(subject(), 'სათაური');
    await fireEvent.press(button('Send'));
    expect(screen.getByText('Write something first.')).toBeOnTheScreen();
    expect(site.sent()).toEqual([]);
  });

  test('a reply starts with what the forum fills in', async () => {
    await open(REPLY_MESSAGE_LINK);
    expect(screen.getByTestId('header-title')).toHaveTextContent('Reply');
    expect(subject().props.value).toBe('Re:მოკლე სათაური');
    expect(text().props.value).toMatch(/^\[QUOTE\]/);
    // Nothing of it was written by the member.
    await back();
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('has the toolbar of a post', async () => {
    await open();
    await fireEvent.changeText(text(), 'გამარჯობა');
    await fireEvent(text(), 'selectionChange', { nativeEvent: { selection: { start: 0, end: 9 } } });
    await fireEvent.press(button('Bold'));
    expect(text().props.value).toBe('[B]გამარჯობა[/B]');
  });

  test('is sent once, and goes back', async () => {
    await open();
    await write();
    const release = hold();
    const send = button('Send');
    await act(async () => {
      void fireEvent.press(send);
      void fireEvent.press(send);
    });
    expect(button('Send')).toBeDisabled();
    expect(text().props.editable).toBe(false);
    await back();
    expect(router.back).not.toHaveBeenCalled();
    await release();
    expect(await screen.findByText('The message was sent.')).toBeOnTheScreen();
    expect(router.back).toHaveBeenCalledTimes(1);
    expect([sent('entered_name'), sent('msg_title'), sent('Post')]).toEqual([
      [AUTHOR.name],
      ['სათაური'],
      ['გამარჯობა'],
    ]);
    await back();
    expect(screen.queryByText(DISCARD_TITLE)).toBeNull();
  });

  describe('with the list underneath', () => {
    const requested = () => site.requests.map(({ url }) => url);

    async function openBoth() {
      await open(
        TO_AUTHOR_LINK,
        <>
          <MessagesScreen />
          <ComposeMessageScreen />
        </>,
      );
      await screen.findByTestId('messages');
    }
    async function send() {
      await write();
      site.requests.length = 0;
      await fireEvent.press(button('Send'));
      await screen.findByText('The message was sent.');
    }

    test('loads the sent messages again', async () => {
      await openBoth();
      await fireEvent.press(screen.getByText('Sent'));
      await waitFor(() => expect(screen.queryByText('ძველი წერილი')).toBeNull());
      await send();
      await waitFor(() => expect(requested()).toEqual(['https://forum.ge/?', SENT_URL]));
    });

    test('does not load the received ones', async () => {
      await openBoth();
      await send();
      expect(requested()).toEqual(['https://forum.ge/?']);
    });
  });

  test('keeps the text and says why when the forum refuses', async () => {
    site.answer = refusedPage();
    await open();
    await write();
    await fireEvent.press(button('Send'));
    expect(await screen.findByText(`${FAILED}\n${UNKNOWN_MEMBER}`)).toBeOnTheScreen();
    expect(text().props.value).toBe('გამარჯობა');
    expect(button('Send')).toBeEnabled();
    expect(router.back).not.toHaveBeenCalled();
  });

  test('does not call it a failure when it may have arrived', async () => {
    site.answer = new Error('Network request failed');
    await open();
    await write();
    await fireEvent.press(button('Send'));
    expect(await screen.findByText(UNSURE)).toBeOnTheScreen();
    expect(text().props.value).toBe('გამარჯობა');
    expect(site.sent()).toHaveLength(1);
  });

  test('is not sent again by itself after a browser check', async () => {
    await open();
    await write();
    site.challenge = ({ method }) => method === 'POST';
    await fireEvent.press(button('Send'));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: 'https://forum.ge/' },
      }),
    );
    site.challenge = null;
    await act(async () => setScreenFocused(false));
    await act(async () => setScreenFocused(true));
    expect(site.sent()).toHaveLength(1);
    expect(text().props.value).toBe('გამარჯობა');
  });

  test('is not left without asking, and is there again if it was kept', async () => {
    const view = await open();
    await write();
    await back();
    expect(screen.getByText(DISCARD_TITLE)).toBeOnTheScreen();
    expect(router.back).not.toHaveBeenCalled();
    await view.unmount();
    await open();
    expect(subject().props.value).toBe('სათაური');
    expect(text().props.value).toBe('გამარჯობა');
  });

  test('shows what the forum says instead of the form', async () => {
    site.pages[TO_AUTHOR_LINK] = refusedPage('This member cannot receive messages');
    setRouteParams({ link: TO_AUTHOR_LINK });
    await renderWithProviders(<ComposeMessageScreen />);
    expect(await screen.findByText(/cannot receive messages/)).toBeOnTheScreen();
  });

  test('is not offered to a guest', async () => {
    await signIn(null);
    setRouteParams({ link: NEW_LINK });
    await renderWithProviders(<ComposeMessageScreen />);
    expect(screen.queryByTestId('posting-text')).toBeNull();
    expect(site.requests).toEqual([]);
  });
});

describe('"Send a message"', () => {
  const TITLE = 'Send a message';

  async function openPostMenu(overrides: Parameters<typeof buildPost>[0]) {
    jest.mocked(fetchTopic).mockResolvedValue(buildTopicPage([buildPost(overrides)]));
    setRouteParams({ id: '1' });
    await renderWithProviders(<TopicScreen />);
    await screen.findByTestId('post-list');
    await pressMenuButton('Actions for post 1');
    expect(menuTitles().length).toBeGreaterThan(0);
  }
  async function openProfileMenu(id: number, messageUrl: string | null) {
    jest.mocked(fetchProfile).mockResolvedValue(buildProfile({ messageUrl }));
    setRouteParams({ id: String(id), name: 'x' });
    await renderWithProviders(<ProfileScreen />);
    await screen.findByTestId('profile');
    await pressMenuButton('More options');
    expect(menuTitles().length).toBeGreaterThan(0);
  }
  const isInMenu = () => menuItem(TITLE) !== undefined;
  const author = { ...buildPost().author, ...AUTHOR };

  test('in the menu of a post opens the form', async () => {
    await openPostMenu({ author, messageUrl: TO_AUTHOR_LINK });
    await pressMenuItem(TITLE);
    opened('/messages/compose', TO_AUTHOR_LINK);
  });

  test('in the menu of a profile opens the form', async () => {
    await openProfileMenu(AUTHOR.id, TO_AUTHOR_LINK);
    await pressMenuItem(TITLE);
    opened('/messages/compose', TO_AUTHOR_LINK);
  });

  test.each([
    ['without a link', null],
    ['with a link to another member', `${NEW_LINK}&MID=5`],
    ['with a link that deletes', DELETE_LINK],
  ])('is missing %s', async (_, messageUrl) => {
    await openPostMenu({ author, messageUrl });
    expect(isInMenu()).toBe(false);
  });

  test('is missing on one’s own posts and profile', async () => {
    const messageUrl = `${NEW_LINK}&MID=${MEMBER.id}`;
    await openPostMenu({ author: { ...author, ...MEMBER }, messageUrl });
    expect(isInMenu()).toBe(false);
    await screen.unmount();
    await openProfileMenu(MEMBER.id, messageUrl);
    expect(isInMenu()).toBe(false);
  });

  test('is missing for guests, though the link is on the page', async () => {
    await signIn(null);
    await openPostMenu({ author, messageUrl: TO_AUTHOR_LINK });
    expect(isInMenu()).toBe(false);
    await screen.unmount();
    await openProfileMenu(AUTHOR.id, TO_AUTHOR_LINK);
    expect(isInMenu()).toBe(false);
  });
});

test('nothing is kept when the forum ends the session', async () => {
  const Notice = () => {
    useSessionEndedNotice();
    return null;
  };
  await renderWithProviders(<Notice />);
  sharedClient.setQueryData([MESSAGES_KEY, 'list', MEMBER.id, 'in', 0], 'kept');
  await act(() => memberSession.observe()(guestHome()));
  expect(memberSession.store.get()).toBeNull();
  expect(sharedClient.getQueryCache().findAll({ queryKey: [MESSAGES_KEY] })).toEqual([]);
});

test('a messenger link inside a message opens nothing', async () => {
  await renderWithProviders(
    <PostBody
      blocks={[
        {
          type: 'paragraph',
          children: [
            { type: 'link', href: DELETE_LINK, children: [{ type: 'text', text: 'press me' }] },
          ],
        },
      ]}
    />,
  );
  await fireEvent.press(screen.getByText('press me'));
  expect(router.push).not.toHaveBeenCalled();
  expect(site.requests).toEqual([]);
});
