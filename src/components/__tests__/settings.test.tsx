import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { BackHandler, Linking } from 'react-native';
import { getAnimatedStyle } from 'react-native-reanimated';

import { fetchHome } from '@/api';
import HomeScreen from '@/app/index';
import SettingsScreen from '@/app/settings';
import { ForumRow } from '@/components/ForumRow';
import { PostFooter } from '@/components/post/PostFooter';
import { PostHeader } from '@/components/post/PostHeader';
import { TopicRow } from '@/components/TopicRow';
import { DEFAULT_SETTINGS, settings } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import { en } from '@/lib/strings';
import { ka } from '@/lib/stringsKa';
import { buildForum, buildPost, buildTopic } from '@/lib/testing/builders';
import { chooseInDropdown, menuItem, menuItems, pressMenuButton } from '@/lib/testing/menu';
import { setScreenFocused } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);

const animatedStyle = getAnimatedStyle as (component: unknown) => unknown;
const TITLE = 'Play Facebook videos with one tap';
const storedSettings = async () => JSON.parse((await AsyncStorage.getItem('settings'))!);

const dropdown = (name: string) => screen.getByRole('combobox', { name });
const shownIn = (row: string, text: string) =>
  within(dropdown(row)).getByText(text, { includeHiddenElements: true });
const expectMenuClosed = () => waitFor(() => expect(menuItems()).toHaveLength(0));

function expectOptions(expected: [label: string, selected: boolean][]) {
  const shown = menuItems().map((item) => [
    within(item).getByTestId('menu-item-title', { includeHiddenElements: true }).props.children,
    item.props.accessibilityState.selected,
  ]);
  expect(shown).toEqual(expected);
}

describe('Settings', () => {
  beforeEach(() => settings.set('facebookDirectPlay', true));

  test('the row shows the setting, changes it and stores it', async () => {
    await renderWithProviders(<SettingsScreen />);
    expect(screen.getByTestId('header-title')).toHaveTextContent('Settings');
    expect(screen.getByText('Privacy')).toBeOnTheScreen();
    const row = () => screen.getByRole('switch', { name: new RegExp(TITLE) });
    expect(row()).toBeChecked();

    await fireEvent.press(screen.getByText(TITLE));
    expect(row()).not.toBeChecked();
    expect(settings.store.get().facebookDirectPlay).toBe(false);
    expect(await storedSettings()).toMatchObject({ facebookDirectPlay: false });

    await fireEvent.press(row());
    expect(row()).toBeChecked();
  });

  test('the tweet row shows the setting, changes it and stores it', async () => {
    await settings.set('autoExpandTweets', true);
    await renderWithProviders(<SettingsScreen />);
    const row = () => screen.getByRole('switch', { name: /Show tweets automatically/ });
    expect(row()).toBeChecked();
    await fireEvent.press(row());
    expect(row()).not.toBeChecked();
    expect(settings.store.get().autoExpandTweets).toBe(false);
    expect(await storedSettings()).toMatchObject({ autoExpandTweets: false });
  });

  test('the TikTok row shows the setting, changes it and stores it', async () => {
    await settings.set('autoExpandTiktok', true);
    await renderWithProviders(<SettingsScreen />);
    const row = () => screen.getByRole('switch', { name: /Show TikTok videos automatically/ });
    expect(row()).toBeChecked();
    await fireEvent.press(row());
    expect(row()).not.toBeChecked();
    expect(settings.store.get().autoExpandTiktok).toBe(false);
    expect(await storedSettings()).toMatchObject({ autoExpandTiktok: false });
  });

  test('the poll row shows the setting, changes it and stores it', async () => {
    await settings.set('pollResultsBeforeVoting', false);
    await renderWithProviders(<SettingsScreen />);
    expect(screen.getByText('Polls')).toBeOnTheScreen();
    const row = () => screen.getByRole('switch', { name: /Show results before voting/ });
    expect(row()).not.toBeChecked();
    await fireEvent.press(row());
    expect(row()).toBeChecked();
    expect(settings.store.get().pollResultsBeforeVoting).toBe(true);
    expect(await storedSettings()).toMatchObject({ pollResultsBeforeVoting: true });
  });

  test('General comes first and holds the language and the theme', async () => {
    await renderWithProviders(<SettingsScreen />);
    const texts = screen.getAllByText(/^(General|Language|Theme|Date and time|Polls|Privacy)$/);
    expect(texts.map((text) => text.props.children)).toEqual([
      'General',
      'Language',
      'Theme',
      'Date and time',
      'Polls',
      'Privacy',
    ]);
    const rows = screen.getAllByRole('combobox').map((row) => row.props.accessibilityLabel);
    expect(rows).toEqual(['Language', 'Theme', 'Time zone']);
    expect(screen.queryByRole('radio')).toBeNull();
  });

  test('choosing a language changes the open page at once and stores the choice', async () => {
    await renderWithProviders(<SettingsScreen />);
    expect(dropdown('Language')).toHaveAccessibilityValue({ text: 'English' });
    expect(shownIn('Language', 'English')).toBeTruthy();

    await pressMenuButton('Language');
    expectOptions([
      ['ქართული', false],
      ['English', true],
    ]);
    await fireEvent.press(menuItem('ქართული'));
    expect(dropdown('ენა')).toHaveAccessibilityValue({ text: 'ქართული' });
    expect(shownIn('ენა', 'ქართული')).toBeTruthy();
    expect(screen.queryByLabelText('Language')).toBeNull();
    expect(screen.getByText('ზოგადი')).toBeOnTheScreen();
    expect(screen.getByTestId('header-title')).toHaveTextContent('პარამეტრები');
    expect(screen.getByText('Facebook-ის ვიდეოების ერთი შეხებით დაკვრა')).toBeOnTheScreen();
    expect(screen.queryByText(TITLE)).toBeNull();
    expect(await storedSettings()).toMatchObject({ language: 'ka' });
    await expectMenuClosed();

    await chooseInDropdown('ენა', 'English');
    expect(screen.getByTestId('header-title')).toHaveTextContent('Settings');
    expect(await storedSettings()).toMatchObject({ language: 'en' });
    await expectMenuClosed();
  });

  test('the theme row shows the setting and changes it', async () => {
    await settings.set('theme', 'dark');
    await renderWithProviders(<SettingsScreen />);
    expect(dropdown('Theme')).toHaveAccessibilityValue({ text: 'Dark' });
    expect(shownIn('Theme', 'Dark')).toBeTruthy();

    await pressMenuButton('Theme');
    expectOptions([
      ['System', false],
      ['Light', false],
      ['Dark', true],
    ]);
    await fireEvent.press(menuItem('Light'));
    expect(dropdown('Theme')).toHaveAccessibilityValue({ text: 'Light' });
    expect(await storedSettings()).toMatchObject({ theme: 'light' });
    await expectMenuClosed();
  });

  test('the theme row in Georgian', async () => {
    await settings.set('theme', 'system');
    await settings.set('language', 'ka');
    await renderWithProviders(<SettingsScreen />);
    expect(dropdown('თემა')).toHaveAccessibilityValue({ text: 'სისტემური' });
    await pressMenuButton('თემა');
    expectOptions([
      ['სისტემური', true],
      ['ნათელი', false],
      ['მუქი', false],
    ]);
  });

  test('a press outside closes the menu and changes nothing', async () => {
    await settings.set('theme', 'dark');
    await renderWithProviders(<SettingsScreen />);
    await pressMenuButton('Theme');
    expect(menuItems()).toHaveLength(3);
    await fireEvent.press(screen.getByLabelText(en.close, { includeHiddenElements: true }));
    await expectMenuClosed();
    expect(settings.store.get().theme).toBe('dark');
  });

  test('the row about forum.ge links opens the system settings of the app', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderWithProviders(<SettingsScreen />);
    expect(screen.getByText(en.settings.openLinksHint)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Open forum.ge links in the app/ }));
    expect(open).toHaveBeenCalledTimes(1);
    expect(snackbarMessage.get()).toBeNull();

    open.mockRejectedValue(new Error('no settings'));
    await fireEvent.press(screen.getByText('Open forum.ge links in the app'));
    expect(await screen.findByText(en.linkFailed)).toBeOnTheScreen();
    await act(() => snackbarMessage.set(null));
    open.mockRestore();
  });

  test('has no drawer', async () => {
    await renderWithProviders(<SettingsScreen />);
    expect(screen.queryByTestId('home-drawer', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByLabelText('Open menu')).toBeNull();
  });
});

describe('Date and time settings', () => {
  const NEW_YORK_WINTER_OFFSET_MINUTES = 300;
  const NOW = Date.UTC(2026, 0, 10, 21, 35);
  const DATE = Date.UTC(2026, 0, 10, 21, 30);
  const EXACT = 'Jan 10, 2026, 16:30';
  const post = buildPost({ date: DATE, edited: { by: 'mod', date: DATE } });
  const topic = buildTopic({ lastPostAt: DATE, lastPoster: { id: 2, name: 'gio' } });
  const forum = buildForum({
    lastPost: { topicId: 3, topicTitle: 'Rules', author: { id: 4, name: 'ana' }, date: DATE },
  });

  beforeEach(async () => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    jest
      .spyOn(Date.prototype, 'getTimezoneOffset')
      .mockReturnValue(NEW_YORK_WINTER_OFFSET_MINUTES);
    await settings.set('clock24', DEFAULT_SETTINGS.clock24);
    await settings.set('relativeTimes', DEFAULT_SETTINGS.relativeTimes);
    await settings.set('timeZone', DEFAULT_SETTINGS.timeZone);
    await renderWithProviders(
      <>
        <SettingsScreen />
        <PostHeader post={post} url="https://forum.ge/" />
        <PostFooter post={post} />
        <TopicRow topic={topic} />
        <ForumRow forum={forum} />
      </>,
    );
  });
  afterEach(() => jest.restoreAllMocks());

  const switchRow = (title: string) => screen.getByRole('switch', { name: new RegExp(title) });

  test('the 24-hour switch changes the clock of times on screen', async () => {
    expect(screen.getByText('Date and time')).toBeOnTheScreen();
    expect(switchRow('24-hour clock')).toBeChecked();
    expect(screen.getByText(`Edited by mod · ${EXACT}`)).toBeOnTheScreen();

    await fireEvent.press(switchRow('24-hour clock'));
    expect(switchRow('24-hour clock')).not.toBeChecked();
    expect(screen.getByText('Edited by mod · Jan 10, 2026, 4:30 PM')).toBeOnTheScreen();
    expect(await storedSettings()).toMatchObject({ clock24: false });
  });

  test('the relative switch makes headers and rows exact', async () => {
    expect(switchRow('Relative times')).toBeChecked();
    expect(screen.getByText('5 min ago')).toBeOnTheScreen();
    expect(screen.getByText('5 min ago · gio')).toBeOnTheScreen();
    expect(screen.getByText('5 min ago · ana')).toBeOnTheScreen();

    await fireEvent.press(switchRow('Relative times'));
    expect(switchRow('Relative times')).not.toBeChecked();
    await fireEvent.press(screen.getByText(EXACT));
    expect(screen.getByText(EXACT)).toBeOnTheScreen();
    expect(screen.getByText('Jan 10, 16:30 · gio')).toBeOnTheScreen();
    expect(screen.getByText('Jan 10, 16:30 · ana')).toBeOnTheScreen();
    expect(screen.queryByText(/min ago( ·|$)/)).toBeNull();
    expect(await storedSettings()).toMatchObject({ relativeTimes: false });
  });

  test('the time zone choice moves times on screen', async () => {
    const { deviceDescription, forumDescription } = en.settings.timeZone;
    const titles = screen.getAllByText(
      /^(Date and time|24-hour clock|Relative times|Time zone|Polls)$/,
    );
    expect(titles.map((title) => title.props.children)).toEqual([
      'Date and time',
      '24-hour clock',
      'Relative times',
      'Time zone',
      'Polls',
    ]);
    expect(dropdown('Time zone')).toHaveAccessibilityValue({ text: 'Device' });
    expect(dropdown('Time zone')).toHaveProp('accessibilityHint', deviceDescription);
    expect(screen.getByText(deviceDescription)).toBeOnTheScreen();
    expect(screen.queryByText(forumDescription)).toBeNull();

    await pressMenuButton('Time zone');
    expectOptions([
      ['Device', true],
      ['Forum', false],
    ]);
    await fireEvent.press(menuItem('Forum'));
    expect(dropdown('Time zone')).toHaveAccessibilityValue({ text: 'Forum' });
    expect(screen.getByText(forumDescription)).toBeOnTheScreen();
    expect(screen.queryByText(deviceDescription)).toBeNull();
    expect(screen.getByText('Edited by mod · Jan 11, 2026, 01:30')).toBeOnTheScreen();
    expect(await storedSettings()).toMatchObject({ timeZone: 'forum' });
    await expectMenuClosed();

    await act(() => settings.set('language', 'ka'));
    expect(dropdown('სასაათო სარტყელი')).toHaveAccessibilityValue({ text: 'ფორუმის' });
    expect(screen.getByText(ka.settings.timeZone.forumDescription)).toBeOnTheScreen();
  });
});

describe('Home drawer', () => {
  let listen: jest.SpyInstance;
  const remove = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    setScreenFocused(true);
    listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove });
    jest.mocked(fetchHome).mockResolvedValue({ categories: [] });
    await renderWithProviders(<HomeScreen />);
  });
  afterEach(() => {
    listen.mockRestore();
    jest.useRealTimers();
  });

  // The state set at the end of the animation reaches the style only with the next timers.
  const settle = async () => {
    await act(() => jest.advanceTimersByTime(3000));
    await act(() => jest.advanceTimersByTime(3000));
  };
  const offset = () => {
    const container = screen.getByTestId('home-drawer').parent!.parent!;
    const { transform } = animatedStyle(container) as { transform: { translateX: number }[] };
    return transform[0].translateX;
  };
  const openMenu = async () => {
    await fireEvent.press(screen.getByLabelText('Open menu'));
    await settle();
  };

  test('the menu button opens it, and Settings closes it and opens the page', async () => {
    expect(offset()).toBeLessThan(0);
    await openMenu();
    expect(offset()).toBe(0);
    await fireEvent.press(screen.getByText('Settings'));
    expect(router.push).toHaveBeenCalledWith('/settings');
    await settle();
    expect(offset()).toBeLessThan(0);
  });

  test('the GitHub link closes it and opens the repository in the browser', async () => {
    await openMenu();
    await fireEvent.press(screen.getByText('GitHub'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://github.com/ralozkolya/forum');
    expect(router.push).not.toHaveBeenCalled();
    await settle();
    expect(offset()).toBeLessThan(0);
  });

  test('Back closes it, and is left alone while it is closed or covered', async () => {
    expect(listen).not.toHaveBeenCalled();
    await openMenu();
    expect(listen).toHaveBeenCalledTimes(1);
    await act(async () => setScreenFocused(false));
    expect(remove).toHaveBeenCalledTimes(1);
    await act(async () => setScreenFocused(true));

    const onBack = listen.mock.lastCall[1] as () => boolean;
    await act(() => {
      expect(onBack()).toBe(true);
    });
    await settle();
    expect(offset()).toBeLessThan(0);
    expect(remove).toHaveBeenCalledTimes(2);
  });
});
