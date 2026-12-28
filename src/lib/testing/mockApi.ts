import type { ForumLink } from '@/api';

function parseForumLink(href: string): ForumLink | null {
  const topic = /showtopic=(\d+)(?:&st=(\d+))?/.exec(href);
  if (topic) {
    return { kind: 'topic', id: Number(topic[1]), offset: Number(topic[2] ?? 0), postId: null };
  }
  const forum = /showforum=(\d+)/.exec(href);
  return forum ? { kind: 'forum', id: Number(forum[1]), offset: 0 } : null;
}

export const mockApi = {
  TOPICS_PER_PAGE: 40,
  POSTS_PER_PAGE: 15,
  fetchHome: jest.fn(),
  fetchCategory: jest.fn(),
  fetchForum: jest.fn(),
  fetchTopic: jest.fn(),
  homeUrl: () => 'https://forum.ge/',
  categoryUrl: (id: number) => `https://forum.ge/?c=${id}`,
  forumUrl: (id: number) => `https://forum.ge/?showforum=${id}`,
  topicUrl: (id: number, offset = 0) => `https://forum.ge/?showtopic=${id}&st=${offset}`,
  lastPageOffset: (total: number, perPage: number) =>
    Math.max(0, Math.ceil(total / perPage) - 1) * perPage,
  parseForumLink,
};
