import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { memberSession } from '@/api/memberSession';
import { browserSession } from '@/api/session';
import TopicScreen from '@/app/topic/[id]';
import { settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { MEMBER } from '@/lib/testing/forumAccount';
import { setRouteParams, setScreenFocused } from '@/lib/testing/mockRouter';
import { BROWSER_USER_AGENT } from '@/lib/testing/mockWebView';
import {
  formPageWithoutNullVote,
  installPollSite,
  NULL_VOTE_BODY,
  TOPIC_ID,
  topicPage,
} from '@/lib/testing/pollSite';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const VOTE_BODY = 'poll_vote=5&submit=Vote!';
const NOTE = 'The results are shown after you vote.';
const VOTED = 'Your vote was recorded.';
const FAILURE = 'Your vote could not be recorded. Try again.';
const NULL_VOTE_FAILURE = 'The request could not be completed. Try again.';
const RESULTS_FAILURE = 'The results could not be loaded.';
const NULL_VOTE = 'View results without voting';
const CONFIRM_TITLE = 'Give up your vote?';
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installPollSite>;

const choice = (name = 'rafthrks lczrgx') => screen.getByRole('radio', { name });
const button = (name: string) => screen.getByRole('button', { name });
const voteButton = () => button('Vote');
const bodies = () => site.votes().map(({ body }) => body);

async function open(offset?: number) {
  setRouteParams({ id: String(TOPIC_ID), ...(offset ? { offset: String(offset) } : {}) });
  await renderWithProviders(<TopicScreen />, { staleTime: 60_000 });
  await screen.findByTestId('post-list');
}

const goTo = (offset: number) => act(async () => router.setParams({ offset: String(offset) }));

async function chooseAndVote() {
  await fireEvent.press(choice());
  await fireEvent.press(voteButton());
}

async function giveUpVote() {
  await fireEvent.press(button(NULL_VOTE));
  await fireEvent.press(button('Give up my vote'));
}

function holdVotes() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => act(async () => release());
}

beforeEach(async () => {
  jest.clearAllMocks();
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  await settings.set('pollResultsBeforeVoting', false);
  snackbarMessage.set(null);
  setScreenFocused(true);
  site = installPollSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('by default a member who has not voted sees only the choices', async () => {
  await open();
  expect(screen.getByText(NOTE)).toBeOnTheScreen();
  expect(screen.queryByTestId('poll-bar-0')).toBeNull();
  expect(screen.queryByText(/^Total votes/)).toBeNull();
  expect(screen.queryByText('Sign in to vote')).toBeNull();
  expect(site.guestRequests()).toEqual([]);
});

test('a choice enables the button, and another one replaces it', async () => {
  await open();
  expect(voteButton()).toBeDisabled();
  await fireEvent.press(choice());
  expect(choice()).toBeChecked();
  expect(voteButton()).toBeEnabled();
  await fireEvent.press(choice('DLC'));
  expect(choice('DLC')).toBeChecked();
  expect(choice()).not.toBeChecked();
});

test('a counted vote is announced and shows the results on every page', async () => {
  await open();
  await goTo(15);
  await waitFor(() => expect(site.requests).toHaveLength(2));
  await chooseAndVote();
  expect(await screen.findByText(VOTED)).toBeOnTheScreen();
  expect(bodies()).toEqual([VOTE_BODY]);
  expect(screen.getByTestId('poll-bar-5')).toHaveStyle({ width: '5%' });
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByText(NULL_VOTE)).toBeNull();

  const loads = site.requests.length;
  await goTo(0);
  expect(screen.getByTestId('poll-bar-5')).toBeOnTheScreen();
  expect(screen.queryByRole('radio')).toBeNull();
  expect(site.requests).toHaveLength(loads);
});

test('two presses before the next render send one vote', async () => {
  const release = holdVotes();
  await open();
  await fireEvent.press(choice());
  await act(async () => {
    void fireEvent.press(voteButton());
    void fireEvent.press(voteButton());
  });
  await release();
  expect(await screen.findByText(VOTED)).toBeOnTheScreen();
  expect(bodies()).toEqual([VOTE_BODY]);
  expect(screen.queryByText(FAILURE)).toBeNull();
});

test('nothing else can be sent during a vote', async () => {
  const release = holdVotes();
  await open();
  await chooseAndVote();
  expect(voteButton()).toBeDisabled();
  expect(button(NULL_VOTE)).toBeDisabled();
  expect(choice()).toBeDisabled();
  await fireEvent.press(button(NULL_VOTE));
  expect(screen.queryByText(CONFIRM_TITLE)).toBeNull();
  await release();
  expect(await screen.findByText(VOTED)).toBeOnTheScreen();
  expect(bodies()).toEqual([VOTE_BODY]);
});

test('a vote that was not counted is explained and can be sent again', async () => {
  site.countsVotes = false;
  await open();
  await chooseAndVote();
  expect(await screen.findByText(FAILURE)).toBeOnTheScreen();
  expect(choice()).toBeChecked();
  expect(voteButton()).toBeEnabled();
  expect(snackbarMessage.get()).toBeNull();

  site.countsVotes = true;
  await fireEvent.press(voteButton());
  expect(await screen.findByText(VOTED)).toBeOnTheScreen();
  expect(screen.queryByText(FAILURE)).toBeNull();
});

describe('giving up the vote', () => {
  test('is confirmed first, and cancelling or dismissing sends nothing', async () => {
    await open();
    await fireEvent.press(button(NULL_VOTE));
    expect(screen.getByText(CONFIRM_TITLE)).toBeOnTheScreen();
    expect(screen.getByText(/you will not be able to vote in this poll afterwards/)).toBeOnTheScreen();
    await fireEvent.press(button('Cancel'));
    expect(screen.queryByText(CONFIRM_TITLE)).toBeNull();

    await fireEvent.press(button(NULL_VOTE));
    await fireEvent.press(screen.getByTestId('modal-backdrop', { includeHiddenElements: true }));
    expect(screen.queryByText(CONFIRM_TITLE)).toBeNull();
    expect(site.votes()).toEqual([]);
  });

  test('sends no choice, even a selected one, and shows the results', async () => {
    const release = holdVotes();
    await open();
    await fireEvent.press(choice());
    await giveUpVote();
    expect(screen.queryByText(CONFIRM_TITLE)).toBeNull();
    expect(voteButton()).toBeDisabled();
    await fireEvent.press(voteButton());
    await release();
    expect(await screen.findByTestId('poll-bar-0')).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(bodies()).toEqual([NULL_VOTE_BODY]);
    expect(snackbarMessage.get()).toBeNull();
  });

  test('that fails is explained', async () => {
    site.countsVotes = false;
    await open();
    await giveUpVote();
    expect(await screen.findByText(NULL_VOTE_FAILURE)).toBeOnTheScreen();
    expect(screen.queryByText(FAILURE)).toBeNull();
    expect(button(NULL_VOTE)).toBeEnabled();
  });

  test('is not offered when the form cannot do it', async () => {
    site.form = formPageWithoutNullVote();
    await open();
    expect(voteButton()).toBeOnTheScreen();
    expect(screen.queryByText(NULL_VOTE)).toBeNull();
  });
});

describe('a browser check', () => {
  beforeEach(async () => {
    await open();
    site.challenge = ({ method }) => method === 'POST';
  });

  async function reachCheck() {
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/verify',
        params: { url: `https://forum.ge/?showtopic=${TOPIC_ID}` },
      }),
    );
    await act(async () => setScreenFocused(false));
  }

  async function passCheck() {
    await browserSession.set(BROWSER_USER_AGENT);
    await act(async () => setScreenFocused(true));
  }

  test('once passed, the vote is sent again', async () => {
    await chooseAndVote();
    await reachCheck();
    site.challenge = null;
    await passCheck();
    expect(await screen.findByText(VOTED)).toBeOnTheScreen();
    expect(bodies()).toEqual([VOTE_BODY, VOTE_BODY]);
  });

  test('once passed, a null vote stays a null vote', async () => {
    await fireEvent.press(choice());
    await giveUpVote();
    await reachCheck();
    site.challenge = null;
    await passCheck();
    expect(await screen.findByTestId('poll-bar-0')).toBeOnTheScreen();
    expect(bodies()).toEqual([NULL_VOTE_BODY, NULL_VOTE_BODY]);
  });

  test('passed in vain, it says so and stops', async () => {
    await chooseAndVote();
    await reachCheck();
    await passCheck();
    expect(await screen.findByText(/still refuses this app/)).toBeOnTheScreen();
    expect(site.votes()).toHaveLength(2);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  test('left, it keeps the choice and sends nothing', async () => {
    await chooseAndVote();
    await reachCheck();
    await act(async () => setScreenFocused(true));
    expect(voteButton()).toBeEnabled();
    expect(choice()).toBeChecked();
    expect(site.votes()).toHaveLength(1);
  });
});

describe('with results before voting', () => {
  test('they join the choices, are loaded once and leave the form working', async () => {
    await settings.set('pollResultsBeforeVoting', true);
    await open();
    await fireEvent.press(choice());
    expect(await screen.findByTestId('poll-bar-5')).toHaveStyle({ width: '5%' });
    expect(screen.getByText('5 votes · 5%')).toBeOnTheScreen();
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(button(NULL_VOTE)).toBeEnabled();
    await goTo(15);
    expect(choice()).toBeChecked();
    expect(site.guestRequests()).toHaveLength(1);

    await fireEvent.press(voteButton());
    expect(await screen.findByText(VOTED)).toBeOnTheScreen();
    expect(site.guestRequests()).toHaveLength(1);
  });

  test('a failure to load them leaves the form working', async () => {
    site.guest = { status: 500, html: '' };
    await settings.set('pollResultsBeforeVoting', true);
    await open();
    expect(await screen.findByText(RESULTS_FAILURE)).toBeOnTheScreen();
    expect(screen.queryByTestId('poll-bar-0')).toBeNull();
    await chooseAndVote();
    expect(await screen.findByText(VOTED)).toBeOnTheScreen();
    expect(screen.queryByText(RESULTS_FAILURE)).toBeNull();
  });

  test('the setting changes an open topic at once', async () => {
    await open();
    await act(() => settings.set('pollResultsBeforeVoting', true));
    expect(await screen.findByTestId('poll-bar-0')).toBeOnTheScreen();
    await act(() => settings.set('pollResultsBeforeVoting', false));
    expect(screen.queryByTestId('poll-bar-0')).toBeNull();
    expect(screen.getByText(NOTE)).toBeOnTheScreen();
  });

  test.each(['a guest', 'a member who has voted'])('%s needs no extra request', async (who) => {
    if (who === 'a guest') site.signedIn = false;
    else site.voted = true;
    await settings.set('pollResultsBeforeVoting', true);
    await open();
    expect(screen.getByTestId('poll-bar-0')).toBeOnTheScreen();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByText(NULL_VOTE)).toBeNull();
    expect(site.requests).toHaveLength(1);
  });
});

test('guests see the results and can go to sign in', async () => {
  site.signedIn = false;
  await open();
  expect(screen.getByTestId('poll-bar-0')).toBeOnTheScreen();
  expect(screen.queryByText(NOTE)).toBeNull();
  await fireEvent.press(button('Sign in to vote'));
  expect(router.push).toHaveBeenCalledWith('/sign-in');
});

test('a later page opened directly has the poll, in Georgian too', async () => {
  await settings.set('language', 'ka');
  await open(15);
  expect(screen.getByText('შედეგები ხმის მიცემის შემდეგ გამოჩნდება.')).toBeOnTheScreen();
  expect(button('ხმის მიცემა')).toBeDisabled();
  expect(site.requests.map(({ url }) => url)).toEqual([topicPage(15)]);
});
