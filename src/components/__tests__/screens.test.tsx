import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { fetchForum, fetchHome, fetchTopic } from '@/api';
import ForumScreen from '@/app/forum/[id]';
import HomeScreen from '@/app/index';
import TopicScreen from '@/app/topic/[id]';
import {
  buildForum,
  buildForumPage,
  buildPost,
  buildTopic,
  buildTopicPage,
  paragraph,
} from '@/lib/testing/builders';
import { pressMenuButton } from '@/lib/testing/menu';
import { setRouteParams } from '@/lib/testing/mockRouter';
import { renderWithProviders } from '@/lib/testing/render';
import { ForumError } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const mockHome = jest.mocked(fetchHome);
const mockForum = jest.mocked(fetchForum);
const mockTopic = jest.mocked(fetchTopic);

beforeEach(() => {
  jest.clearAllMocks();
  setRouteParams({});
});

describe('Home', () => {
  test('lists forums and follows a redirect row to its category', async () => {
    mockHome.mockResolvedValue({
      categories: [
        {
          id: 1,
          name: 'Main',
          forums: [
            buildForum({
              subforums: [{ id: 11, name: 'Sub' }],
              lastPost: { topicId: 77, topicTitle: 'Latest', author: { id: 1, name: 'gio' }, date: null },
            }),
            buildForum({ id: 2, name: 'Hidden', redirect: { kind: 'category', id: 30 } }),
          ],
        },
      ],
    });
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByText('Main')).toBeOnTheScreen();
    expect(screen.getAllByText('1.2K topics · 34K posts')).toHaveLength(2);

    await fireEvent.press(screen.getByText('Hidden'));
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/category/[id]', params: { id: '30' } });
    await fireEvent.press(screen.getByText('Sub'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/forum/[id]',
      params: { id: '11', name: 'Sub' },
    });
    await fireEvent.press(screen.getByText('Latest'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/topic/[id]',
      params: { id: '77', title: 'Latest' },
    });
  });
});

describe('Forum', () => {
  test('shows pinned and normal topics, then loads and de-duplicates the next page', async () => {
    setRouteParams({ id: '5', name: 'From params' });
    let finishLoading = () => {};
    const loading = new Promise<void>((resolve) => (finishLoading = resolve));
    mockForum.mockImplementation(async (_id, query) => {
      if (query?.offset === 40) {
        return buildForumPage(
          [buildTopic({ id: 2, title: 'Normal' }), buildTopic({ id: 3, title: 'Older' })],
          40,
          60,
        );
      }
      await loading;
      return buildForumPage(
        [
          buildTopic({ id: 1, title: 'Rules', pinned: true }),
          buildTopic({ id: 2, title: 'Normal', pageCount: 4, lastPageOffset: 45 }),
        ],
        0,
        60,
      );
    });
    await renderWithProviders(<ForumScreen />);
    expect(screen.getByTestId('header-title')).toHaveTextContent('From params');
    await act(async () => finishLoading());
    expect(await screen.findByText('Rules')).toBeOnTheScreen();
    expect(screen.getByTestId('header-title')).toHaveTextContent('Cars');
    expect(screen.getByText('Pinned')).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText('Open last page (4)'));
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/topic/[id]',
      params: { id: '2', title: 'Normal', offset: '45' },
    });

    await fireEvent(screen.getByTestId('topic-list'), 'endReached', { distanceFromEnd: 0 });
    expect(await screen.findByText('Older')).toBeOnTheScreen();
    expect(mockForum.mock.calls.map(([, query]) => query?.offset)).toEqual([0, 40]);
    expect(screen.getAllByText('Normal')).toHaveLength(1);
  });

  test('changing the sort refetches with the new key', async () => {
    setRouteParams({ id: '5' });
    mockForum.mockResolvedValue(buildForumPage([buildTopic()]));
    await renderWithProviders(<ForumScreen />);
    await screen.findByText('Topic');
    await pressMenuButton('Sort topics');
    await fireEvent.press(await screen.findByText('Views', { includeHiddenElements: true }));
    await waitFor(() =>
      expect(mockForum).toHaveBeenLastCalledWith(
        5,
        { offset: 0, sortKey: 'views', sortDirection: 'desc' },
        expect.anything(),
      ),
    );
  });

  test('shows the empty state', async () => {
    setRouteParams({ id: '5' });
    mockForum.mockResolvedValue(buildForumPage([]));
    await renderWithProviders(<ForumScreen />);
    expect(await screen.findByText('No topics in this forum.')).toBeOnTheScreen();
  });

  test('maps a ForumError and retries', async () => {
    setRouteParams({ id: '5' });
    mockForum.mockRejectedValueOnce(new ForumError('not_found', 'x'));
    mockForum.mockResolvedValueOnce(buildForumPage([buildTopic({ title: 'Back again' })]));
    await renderWithProviders(<ForumScreen />);
    expect(await screen.findByText(/does not exist/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Retry'));
    expect(await screen.findByText('Back again')).toBeOnTheScreen();
  });

  test('rejects an invalid id without calling the site', async () => {
    setRouteParams({ id: 'abc' });
    await renderWithProviders(<ForumScreen />);
    expect(await screen.findByText(/does not exist/)).toBeOnTheScreen();
    expect(mockForum).not.toHaveBeenCalled();
  });
});

describe('Topic', () => {
  beforeEach(() => {
    setRouteParams({ id: '9', title: 'Best...' });
    mockTopic.mockImplementation(async (_id, query) => {
      const offset = query?.offset ?? 0;
      const number = offset + 1;
      return {
        ...buildTopicPage(
          [
            buildPost({
              id: number,
              number,
              body: [paragraph(`post ${number}`)],
              edited: { by: 'mod', date: null },
              signature: [paragraph('my signature')],
            }),
          ],
          offset,
          40,
        ),
        poll: {
          question: 'Which one?',
          options: [
            { text: 'Red', votes: 3, percent: null, value: null },
            { text: 'Blue', votes: 1, percent: null, value: null },
          ],
          totalVotes: null,
          voteForm: null,
        },
      };
    });
  });

  test('renders posts and the poll', async () => {
    await renderWithProviders(<TopicScreen />);
    expect(await screen.findByText('post 1')).toBeOnTheScreen();
    expect(screen.getByText('All about cars')).toBeOnTheScreen();
    expect(screen.getByText('nino')).toBeOnTheScreen();
    expect(screen.getByText('Edited by mod')).toBeOnTheScreen();
    expect(screen.getByText('my signature')).toBeOnTheScreen();
    expect(screen.getByText('Which one?')).toBeOnTheScreen();
    expect(screen.getByTestId('poll-bar-0')).toHaveStyle({ width: '75%' });
  });

  test('pager moves to the next and last offsets', async () => {
    await renderWithProviders(<TopicScreen />);
    await screen.findByText('Page 1 of 3');
    await fireEvent.press(screen.getByLabelText('Next page'));
    expect(router.setParams).toHaveBeenLastCalledWith({ offset: '15' });
    expect(await screen.findByText('post 16')).toBeOnTheScreen();
    expect(screen.getByText('Page 2 of 3')).toBeOnTheScreen();
    expect(screen.getByText('Which one?')).toBeOnTheScreen();
    expect(screen.queryByText('All about cars')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Last page'));
    expect(await screen.findByText('post 31')).toBeOnTheScreen();
    expect(screen.getByLabelText('Next page')).toBeDisabled();
  });

  test('jump dialog validates the page number', async () => {
    await renderWithProviders(<TopicScreen />);
    await fireEvent.press(await screen.findByText('Page 1 of 3'));
    const input = await screen.findByTestId('text-input-outlined');
    await fireEvent.changeText(input, '7');
    await fireEvent.press(screen.getByText('Go'));
    expect(router.setParams).not.toHaveBeenCalled();
    await fireEvent.changeText(input, '3');
    await fireEvent.press(screen.getByText('Go'));
    expect(router.setParams).toHaveBeenCalledWith({ offset: '30' });
  });

  test('shows an error for a missing topic', async () => {
    mockTopic.mockRejectedValue(new ForumError('not_found', 'gone'));
    await renderWithProviders(<TopicScreen />);
    expect(await screen.findByText(/does not exist/)).toBeOnTheScreen();
    expect(screen.getByText('Open in browser')).toBeOnTheScreen();
  });
});
