import type {
  BlockNode,
  ForumPage,
  ForumSummary,
  Post,
  Profile,
  TopicPage,
  TopicSummary,
} from '@/models/types';

export const paragraph = (text: string): BlockNode => ({
  type: 'paragraph',
  children: [{ type: 'text', text }],
});

type EmbedNode = Extract<BlockNode, { type: 'embed' }>;

export const buildEmbed = (overrides: Partial<EmbedNode> = {}): EmbedNode => ({
  type: 'embed',
  provider: 'youtube',
  url: 'https://www.youtube.com/watch?v=aB3dE6gH9jK',
  videoId: 'aB3dE6gH9jK',
  isVideo: true,
  width: null,
  height: null,
  ...overrides,
});

export const buildForum = (overrides: Partial<ForumSummary> = {}): ForumSummary => ({
  id: 1,
  name: 'General',
  description: null,
  topicCount: 1200,
  postCount: 34_000,
  subforums: [],
  lastPost: null,
  redirect: null,
  ...overrides,
});

export const buildTopic = (overrides: Partial<TopicSummary> = {}): TopicSummary => ({
  id: 1,
  title: 'Topic',
  description: null,
  pinned: false,
  locked: false,
  poll: false,
  movedToForumId: null,
  starter: { id: 1, name: 'starter' },
  startedAt: null,
  replyCount: 3,
  viewCount: 12_431,
  lastPostAt: null,
  lastPoster: null,
  lastPageOffset: 0,
  unread: false,
  firstUnreadUrl: null,
  ...overrides,
});

export const buildForumPage = (
  topics: TopicSummary[],
  offset = 0,
  totalItems = topics.length,
): ForumPage => ({
  forum: { id: 5, name: 'Cars' },
  breadcrumbs: [],
  subforums: [],
  topics,
  pagination: {
    offset,
    perPage: 40,
    totalItems,
    currentPage: offset / 40 + 1,
    totalPages: Math.max(1, Math.ceil(totalItems / 40)),
  },
  newTopicUrl: null,
  trackUrl: null,
});

export const buildPost = (overrides: Partial<Post> = {}): Post => ({
  id: 100,
  number: 1,
  date: null,
  author: {
    id: 7,
    name: 'nino',
    title: null,
    group: 'Members',
    avatarUrl: null,
    postCount: null,
    joined: null,
  },
  body: [paragraph('Hello')],
  signature: null,
  edited: null,
  ignoreUrl: null,
  reportUrl: null,
  quoteUrl: null,
  editUrl: null,
  messageUrl: null,
  ignored: false,
  ...overrides,
});

export const buildTopicPage = (posts: Post[], offset = 0, totalItems = posts.length): TopicPage => ({
  topic: { id: 9, title: 'Best cars', description: 'All about cars', forumId: 5 },
  breadcrumbs: [],
  poll: null,
  posts,
  pagination: {
    offset,
    perPage: 15,
    totalItems,
    currentPage: offset / 15 + 1,
    totalPages: Math.max(1, Math.ceil(totalItems / 15)),
  },
  replyUrl: null,
  trackUrl: null,
});

// Only what every member has.
export const buildProfile = (overrides: Partial<Profile> = {}): Profile => ({
  name: 'nino',
  title: null,
  group: 'Members',
  avatarUrl: null,
  activity: {
    postCount: 0,
    postsPerDay: null,
    joined: null,
    lastPostAt: null,
    mostActiveIn: null,
    online: null,
    warnLevel: null,
  },
  information: { website: null, birthday: null, location: null, interests: null, gender: null },
  contact: { skype: null, icq: null, yahoo: null, msn: null },
  signature: null,
  messageUrl: null,
  contactUrl: null,
  postsSearchUrl: null,
  ...overrides,
});
