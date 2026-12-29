export type Timestamp = number;

export interface ForumRef {
  id: number;
  name: string;
}

export interface UserRef {
  id: number | null;
  name: string;
}

export type RedirectTarget =
  | { kind: 'category'; id: number }
  | { kind: 'external'; url: string | null };

export interface ForumLastPost {
  topicId: number;
  // The homepage cuts long titles and ends them with "...".
  topicTitle: string | null;
  author: UserRef | null;
  date: Timestamp | null;
}

export interface ForumSummary {
  id: number;
  name: string;
  description: string | null;
  topicCount: number | null;
  postCount: number | null;
  subforums: ForumRef[];
  lastPost: ForumLastPost | null;
  redirect: RedirectTarget | null;
}

export interface Category {
  id: number;
  name: string;
  forums: ForumSummary[];
}

export interface HomePage {
  categories: Category[];
}

export interface Breadcrumb {
  kind: 'home' | 'category' | 'forum';
  id: number | null;
  name: string;
}

export interface Pagination {
  offset: number;
  perPage: number;
  totalItems: number;
  currentPage: number;
  totalPages: number;
}

export interface TopicSummary {
  id: number;
  title: string;
  description: string | null;
  pinned: boolean;
  locked: boolean;
  poll: boolean;
  // Set on "moved" rows: the forum the topic now lives in, which may be closed to guests.
  movedToForumId: number | null;
  starter: UserRef | null;
  startedAt: Timestamp | null;
  replyCount: number | null;
  viewCount: number | null;
  lastPostAt: Timestamp | null;
  lastPoster: UserRef | null;
  pageCount: number;
}

export type TopicSortKey =
  | 'last_post'
  | 'title'
  | 'starter_name'
  | 'posts'
  | 'views'
  | 'start_date'
  | 'last_poster_name';

export type SortDirection = 'asc' | 'desc';

export interface ForumQuery {
  offset?: number;
  sortKey?: TopicSortKey;
  sortDirection?: SortDirection;
}

export interface ForumPage {
  forum: ForumRef;
  breadcrumbs: Breadcrumb[];
  subforums: ForumSummary[];
  topics: TopicSummary[];
  pagination: Pagination;
}

export interface TextMarks {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  // Relative to the body font size; 1 is normal.
  scale?: number;
}

export type InlineNode =
  | { type: 'text'; text: string; marks?: TextMarks }
  | { type: 'link'; href: string; children: InlineNode[] }
  | { type: 'emoticon'; code: string; url: string }
  | { type: 'lineBreak' };

export type EmbedProvider = 'youtube' | 'facebook' | 'twitter' | 'other';

export type BlockNode =
  | { type: 'paragraph'; children: InlineNode[] }
  | {
      type: 'image';
      url: string;
      width: number | null;
      height: number | null;
      // Present when the image is a thumbnail wrapped in a link to something else.
      linkUrl: string | null;
      attachment: boolean;
    }
  | { type: 'quote'; author: string | null; date: string | null; children: BlockNode[] }
  | { type: 'code'; text: string }
  | { type: 'spoiler'; label: string | null; children: BlockNode[] }
  | { type: 'notice'; children: BlockNode[] }
  | {
      type: 'embed';
      provider: EmbedProvider;
      url: string;
      // YouTube only.
      videoId: string | null;
      isVideo: boolean;
      // The size the post's iframe asked for.
      width: number | null;
      height: number | null;
    };

export interface PostAuthor extends UserRef {
  title: string | null;
  group: string | null;
  avatarUrl: string | null;
  postCount: number | null;
  joined: string | null;
}

export interface PostEdit {
  by: string;
  date: Timestamp | null;
}

export interface Post {
  id: number;
  // 1-based position in the topic, derived from the page offset.
  number: number;
  date: Timestamp | null;
  author: PostAuthor;
  body: BlockNode[];
  signature: BlockNode[] | null;
  edited: PostEdit | null;
}

export interface PollOption {
  text: string;
  votes: number;
  percent: number | null;
}

export interface Poll {
  question: string;
  options: PollOption[];
  totalVotes: number | null;
}

export interface TopicInfo {
  id: number;
  title: string;
  description: string | null;
  forumId: number | null;
}

export interface TopicQuery {
  offset?: number;
}

export interface TopicPage {
  topic: TopicInfo;
  breadcrumbs: Breadcrumb[];
  poll: Poll | null;
  posts: Post[];
  pagination: Pagination;
}

export type ForumErrorKind =
  | 'not_found'
  | 'no_permission'
  | 'site_message'
  | 'blocked'
  | 'network'
  | 'http'
  | 'parse';

export class ForumError extends Error {
  readonly kind: ForumErrorKind;
  readonly url: string | null;
  // A browser check that came back although the user had just passed one.
  readonly afterVerification: boolean;

  constructor(
    kind: ForumErrorKind,
    message: string,
    url: string | null = null,
    afterVerification = false,
  ) {
    super(message);
    this.name = 'ForumError';
    this.kind = kind;
    this.url = url;
    this.afterVerification = afterVerification;
  }
}
