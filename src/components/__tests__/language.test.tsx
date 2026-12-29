import { act, fireEvent, screen } from '@testing-library/react-native';

import { fetchForum, fetchTopic } from '@/api';
import ForumScreen from '@/app/forum/[id]';
import TopicScreen from '@/app/topic/[id]';
import { settings } from '@/lib/settings';
import { buildForumPage, buildPost, buildTopic, buildTopicPage } from '@/lib/testing/builders';
import { setRouteParams } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';
import { ForumError } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const mockForum = jest.mocked(fetchForum);
const mockTopic = jest.mocked(fetchTopic);
const EDITED_AT = new Date(2019, 2, 4, 9, 5).getTime();

beforeEach(() => setRouteParams({ id: '5' }));

test('a forum in Georgian', async () => {
  await settings.set('language', 'ka');
  mockForum.mockResolvedValue(
    buildForumPage([buildTopic({ title: 'Rules', pinned: true, pageCount: 4 }), buildTopic({ id: 2 })]),
  );
  await renderWithProviders(<ForumScreen />);
  expect(await screen.findByText('Rules')).toBeOnTheScreen();
  expect(screen.getByText('მიმაგრებული')).toBeOnTheScreen();
  expect(screen.getAllByText('ავტორი: starter')).toHaveLength(2);
  expect(screen.getAllByLabelText('3 პასუხი')).toHaveLength(2);
  expect(screen.getByLabelText('ბოლო გვერდის გახსნა (4)')).toBeOnTheScreen();
});

test('an error in Georgian', async () => {
  await settings.set('language', 'ka');
  mockForum.mockRejectedValue(new ForumError('blocked', 'x', 'https://forum.ge/?showforum=5'));
  await renderWithProviders(<ForumScreen />);
  expect(await screen.findByText(/„შემოწმების გავლა“/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'შემოწმების გავლა' })).toBeOnTheScreen();
  expect(screen.getByText('ხელახლა ცდა')).toBeOnTheScreen();
  expect(screen.getByText('ბრაუზერში გახსნა')).toBeOnTheScreen();
});

test('changing the language updates an open topic without losing its state', async () => {
  mockTopic.mockResolvedValue(
    buildTopicPage([buildPost({ date: EDITED_AT, edited: { by: 'mod', date: EDITED_AT } })], 0, 40),
  );
  await renderWithProviders(<TopicScreen />);
  expect(await screen.findByText('Edited by mod · Mar 4, 2019, 09:05')).toBeOnTheScreen();
  // Shows the date with its time, which is state of a memoized list row.
  await fireEvent(screen.getByLabelText('Mar 4, 2019, 09:05'), 'longPress');

  await act(() => settings.set('language', 'ka'));
  expect(screen.getByText('ბოლო ცვლილება: mod · 4 მარ. 2019, 09:05')).toBeOnTheScreen();
  expect(screen.getByText('4 მარ. 2019, 09:05')).toBeOnTheScreen();
  expect(screen.getByText('გვერდი 1 / 3')).toBeOnTheScreen();
  expect(screen.getByLabelText('შემდეგი გვერდი')).toBeOnTheScreen();
  expect(screen.getByLabelText('მოქმედებები პოსტისთვის 1')).toBeOnTheScreen();
  expect(mockTopic).toHaveBeenCalledTimes(1);
});
