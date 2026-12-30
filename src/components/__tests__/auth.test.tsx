import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';

import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import HomeScreen from '@/app/index';
import SignInScreen from '@/app/sign-in';
import { useSessionEndedNotice } from '@/hooks/useSessionEndedNotice';
import { activePlayerId, snackbarMessage, viewerImageUrl } from '@/lib/store';
import { installForumAccount, MEMBER } from '@/lib/testing/forumAccount';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { BROWSER_USER_AGENT } from '@/lib/testing/mockWebView';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
// The real list keeps updating by timer after a test has ended.
jest.mock('@/components/CategoryList', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return { CategoryList: () => createElement(View, { testID: 'category-list' }) };
});

const HOME = 'https://forum.ge/';
const PASSWORD = 'zq-secret-7';
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installForumAccount>;
let client: QueryClient;

// Home stays mounted underneath the sign-in screen, as in the root stack.
function App() {
  const [signingIn, setSigningIn] = useState(false);
  const queryClient = useQueryClient();
  useEffect(() => {
    client = queryClient;
  }, [queryClient]);
  useSessionEndedNotice();
  jest.mocked(router.push).mockImplementation((href) => {
    if (href === '/sign-in') setSigningIn(true);
  });
  jest.mocked(router.back).mockImplementation(() => setSigningIn(false));
  return (
    <>
      <HomeScreen />
      {signingIn ? <SignInScreen /> : null}
    </>
  );
}

const hidden = { includeHiddenElements: true };
const drawerText = (text: string) => screen.queryByText(text, hidden);
const username = () => screen.getByTestId('sign-in-username');
const password = () => screen.getByTestId('sign-in-password');
const submitButton = () => screen.getByRole('button', { name: 'Sign in' });
const homeLoads = () => site.requests.filter(({ url }) => url === HOME).length;
const posts = () => site.requests.filter(({ method }) => method === 'POST').length;

async function start(options?: { signedIn: boolean }) {
  site = installForumAccount(PASSWORD, options);
  await renderWithProviders(<App />);
  await screen.findByTestId('category-list');
}

async function openSignIn() {
  await start();
  await fireEvent.press(screen.getByText('Sign in', hidden));
  // The form comes two frames after its screen.
  await screen.findByTestId('sign-in-username');
}

async function fill(name: string, secret: string) {
  await fireEvent.changeText(username(), name);
  await fireEvent.changeText(password(), secret);
}

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(null));
  snackbarMessage.set(null);
  setRouteParams({});
  setScreenFocused(true);
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('the form', () => {
  beforeEach(openSignIn);

  test('needs both fields', async () => {
    expect(submitButton()).toBeDisabled();
    await fill('nino', '');
    expect(submitButton()).toBeDisabled();
    await fill('  ', PASSWORD);
    expect(submitButton()).toBeDisabled();
    await fireEvent(password(), 'submitEditing');
    expect(posts()).toBe(0);
    await fill('nino', PASSWORD);
    expect(submitButton()).toBeEnabled();
  });

  test('hides the password until asked, and suits password managers', async () => {
    expect(password().props).toMatchObject({
      secureTextEntry: true,
      importantForAutofill: 'yes',
      autoCapitalize: 'none',
    });
    expect(username().props).toMatchObject({
      importantForAutofill: 'yes',
      autoCapitalize: 'none',
      autoCorrect: false,
    });
    await fireEvent.press(screen.getByLabelText('Show password'));
    expect(password().props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByLabelText('Hide password'));
    expect(password().props.secureTextEntry).toBe(true);
  });

  test('wrong credentials are explained and the password is cleared', async () => {
    await fill('nino', 'wrong');
    await fireEvent.press(submitButton());
    expect(await screen.findByText('Wrong username or password.')).toBeOnTheScreen();
    expect(password().props.value).toBe('');
    expect(username().props.value).toBe('nino');
    expect(submitButton()).toBeDisabled();
    expect(router.back).not.toHaveBeenCalled();
  });

  test('any other failure gets the general message', async () => {
    site.login = { status: 500, html: 'Fatal error' };
    await fill('nino', PASSWORD);
    await fireEvent.press(submitButton());
    expect(await screen.findByText('Could not sign in. Try again.')).toBeOnTheScreen();
    expect(password().props.value).toBe('');
    expect(screen.queryByText(/Fatal/)).toBeNull();
  });

  test('links open the pages of the forum in the browser', async () => {
    await fireEvent.press(screen.getByText('Forgot password?'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(`${HOME}?act=Reg&CODE=10`);
    await fireEvent.press(screen.getByText('Register'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(`${HOME}?act=Reg&CODE=00`);
  });

  describe('with a browser check', () => {
    beforeEach(async () => {
      site.challenge = () => true;
      await fill('nino', PASSWORD);
      await fireEvent.press(submitButton());
      await waitFor(() =>
        expect(router.push).toHaveBeenLastCalledWith({
          pathname: '/verify',
          params: { url: `${HOME}?act=Login&CODE=00` },
        }),
      );
      await act(async () => setScreenFocused(false));
    });

    test('passing it continues the sign-in', async () => {
      site.challenge = null;
      await browserSession.set(BROWSER_USER_AGENT);
      await act(async () => setScreenFocused(true));
      await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
      expect(posts()).toBe(1);
      expect(drawerText(`Signed in as ${MEMBER.name}`)).not.toBeNull();
    });

    test('passing it in vain says so', async () => {
      await browserSession.set(BROWSER_USER_AGENT);
      await act(async () => setScreenFocused(true));
      expect(await screen.findByText(/still refuses this app/)).toBeOnTheScreen();
      expect(password().props.value).toBe('');
    });

    test('leaving it forgets the password', async () => {
      await act(async () => setScreenFocused(true));
      expect(password().props.value).toBe('');
      expect(posts()).toBe(0);
    });
  });
});

test('signing in closes the screen, updates the drawer and loads pages again', async () => {
  await openSignIn();
  expect(drawerText('Sign out')).toBeNull();
  const before = homeLoads();
  await fill('nino', PASSWORD);
  await fireEvent.press(submitButton());
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(screen.queryByTestId('sign-in-password')).toBeNull();
  expect(drawerText(`Signed in as ${MEMBER.name}`)).not.toBeNull();
  expect(drawerText('Sign out')).not.toBeNull();
  expect(drawerText('Sign in')).toBeNull();
  expect(drawerText('Settings')).not.toBeNull();
  expect(drawerText('GitHub')).not.toBeNull();
  // One load confirms the session, the other refreshes the screen.
  await waitFor(() => expect(homeLoads()).toBe(before + 2));
});

test('a member has their own profile first in the drawer', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Profile')).not.toBeNull());
  const items = within(screen.getByTestId('home-drawer', hidden))
    .getAllByText(/^(Profile|Ignored members|Sign out)$/, hidden)
    .map((item) => String(item.props.children));
  expect(items).toEqual(['Profile', 'Ignored members', 'Sign out']);
  await fireEvent.press(screen.getByText('Profile', hidden));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/user/[id]',
    params: { id: String(MEMBER.id), name: MEMBER.name },
  });
  await fireEvent.press(screen.getByText('Sign out', hidden));
  await waitFor(() => expect(drawerText('Profile')).toBeNull());
});

test('only a member has the list of ignored members in the drawer', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Ignored members')).not.toBeNull());
  await fireEvent.press(screen.getByText('Ignored members', hidden));
  expect(router.push).toHaveBeenCalledWith('/ignored');
  await fireEvent.press(screen.getByText('Sign out', hidden));
  await waitFor(() => expect(drawerText('Ignored members')).toBeNull());
});

test('signing out updates the drawer, says so and loads pages again', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Sign out')).not.toBeNull());
  await fireEvent.press(screen.getByText('Sign out', hidden));
  expect(await screen.findByText('Signed out.')).toBeOnTheScreen();
  expect(drawerText('Sign in')).not.toBeNull();
  expect(drawerText(`Signed in as ${MEMBER.name}`)).toBeNull();
  // The first load, the logout link, the confirmation, the refresh.
  await waitFor(() => expect(homeLoads()).toBe(4));
  expect(snackbarMessage.get()).toBe('Signed out.');
});

test('a sign-out that fails keeps the member', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Sign out')).not.toBeNull());
  site.logoutWorks = false;
  site.cookiesClear = false;
  await fireEvent.press(screen.getByText('Sign out', hidden));
  expect(await screen.findByText('Could not sign out. Try again.')).toBeOnTheScreen();
  expect(drawerText('Sign out')).not.toBeNull();
});

test('a browser check does not keep a member from signing out', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Sign out')).not.toBeNull());
  site.challenge = () => site.signedIn;
  await fireEvent.press(screen.getByText('Sign out', hidden));
  expect(await screen.findByText('Signed out.')).toBeOnTheScreen();
  expect(drawerText('Sign in')).not.toBeNull();
  expect(router.push).not.toHaveBeenCalled();
});

test('a session that ends by itself is announced', async () => {
  await start({ signedIn: true });
  await waitFor(() => expect(drawerText('Sign out')).not.toBeNull());
  site.signedIn = false;
  await act(() => client.refetchQueries());
  expect(await screen.findByText('Your session has ended. Sign in again.')).toBeOnTheScreen();
  expect(drawerText('Sign in')).not.toBeNull();
});

test.each(['wrong', 'right', 'offline'])(
  'the password leaks nowhere when it is %s',
  async (outcome) => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      jest.spyOn(console, level).mockImplementation(() => {}),
    );
    const messages: unknown[] = [];
    const stop = snackbarMessage.subscribe(() => messages.push(snackbarMessage.get()));
    await openSignIn();
    const secret = outcome === 'wrong' ? 'zq-secret-wrong' : PASSWORD;
    if (outcome === 'offline') {
      const working = globalThis.fetch;
      globalThis.fetch = (async (url: string, init?: RequestInit) => {
        if (init?.method === 'POST') throw new Error(`failed: ${String(init.body)}`);
        return working(url, init);
      }) as typeof fetch;
    }
    await fill('nino', secret);
    await fireEvent.press(submitButton());
    if (outcome === 'right') await waitFor(() => expect(router.back).toHaveBeenCalled());
    else await waitFor(() => expect(password().props.value).toBe(''));
    stop();

    const queries = client.getQueryCache().getAll();
    const everything = JSON.stringify([
      spies.flatMap((spy) => spy.mock.calls.flat().map(String)),
      jest.mocked(AsyncStorage.setItem).mock.calls,
      await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()),
      messages,
      queries.map(({ queryKey, state }) => [queryKey, state.data, String(state.error)]),
      client.getMutationCache().getAll().map(({ state }) => state),
      [memberSession.store, viewerImageUrl, activePlayerId].map((store) => store.get()),
      jest.mocked(router.push).mock.calls,
      site.requests.map(({ url, headers }) => [url, headers]),
    ]);
    spies.forEach((spy) => spy.mockRestore());
    expect(everything).not.toContain('zq-secret');
    expect(everything).toContain('home');
  },
);
