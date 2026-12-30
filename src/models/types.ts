export type Timestamp = number;

// A date without a time, as midnight UTC. Never convert it to another time zone.
export type CalendarDate = number;

export interface ForumRef {
  id: number;
  name: string;
}

export interface UserRef {
  id: number | null;
  name: string;
}

/** Who is signed in. */
export interface Member extends UserRef {
  /** Minutes east of UTC of the times the forum shows this member; undefined until it is known. */
  utcOffset?: number;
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
  lastPageOffset: number;
  /** Whether the signed-in member has not seen its latest posts. Never for guests. */
  unread: boolean;
  /** The forum's own link to the first unread post, if the row has one. */
  firstUnreadUrl: string | null;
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
  /** Null when the forum takes no new topics. Guests get the link too, but not the form. */
  newTopicUrl: string | null;
  /** The forum's link that subscribes the member to the section. Guests do not get it. */
  trackUrl: string | null;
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
  // The scale of the text it stands in, when that is not 1.
  | { type: 'emoticon'; code: string; url: string; scale?: number }
  | { type: 'lineBreak' };

export interface VideoMetadata {
  aspectRatio: number | null;
  posterUrl: string | null;
}

export type EmbedProvider = 'youtube' | 'facebook' | 'twitter' | 'tiktok' | 'other';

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
      // YouTube and TikTok only.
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
  /** The forum gives these two links to members only. */
  ignoreUrl: string | null;
  reportUrl: string | null;
  /** Null when the topic takes no replies. Guests get the link too, but not the form. */
  quoteUrl: string | null;
  /** The forum gives this link to the author only, for a limited time after posting. */
  editUrl: string | null;
  /** The forum's link for writing to the author. Guests get it too, but not the form. */
  messageUrl: string | null;
  /** Whether the member ignores the author. The post is on the page all the same. */
  ignored: boolean;
}

export interface IgnoredMember {
  id: number;
  name: string;
  joined: CalendarDate | null;
  postCount: number | null;
  /** Ignoring and its opposite have the same address: every request to it changes the state. */
  toggleUrl: string;
}

export interface PollOption {
  text: string;
  /** Null until the member has voted. */
  votes: number | null;
  percent: number | null;
  /** What the vote form sends for this choice; null when the poll shows results. */
  value: number | null;
}

export type FormField = [name: string, value: string];

export interface ReportForm {
  action: string;
  hidden: FormField[];
  /** The name of the field for the member's text. */
  messageField: string;
  maxLength: number | null;
}

export interface PostingField {
  name: string;
  /** What the forum has filled in. */
  value: string;
  maxLength: number | null;
}

/** An emoticon the forum offers, as the code that stands for it and its image. */
export interface Emoticon {
  code: string;
  url: string;
}

/** What a form of the forum offers for writing a text. */
export interface EditorTools {
  /** The BBCode tags that the form has buttons for, in capitals. */
  tags: string[];
  /** Only some of the forum's. */
  emoticons: Emoticon[];
  /** The page with all of them. */
  emoticonsUrl: string | null;
}

/** The forum's form for a reply or a new topic. */
export interface PostingForm extends EditorTools {
  action: string;
  /** What the form sends besides the member's text and the button. */
  fields: FormField[];
  /** What each button adds to the form when it is pressed. */
  submit: FormField;
  preview: FormField | null;
  /** The title of the topic or, for a new one, the name of the forum. */
  subject: string;
  message: PostingField;
  /** The quoted post, which the forum puts above the text by itself. */
  quote: PostingField | null;
  /** Only in the form for a new topic. */
  title: PostingField | null;
  description: PostingField | null;
  /** Null where the forum takes no files. */
  attachment: AttachmentField | null;
  /** The box that subscribes the member to the topic. */
  subscribe: { field: FormField; checked: boolean } | null;
}

/** The form's field for a file. It takes one. */
export interface AttachmentField {
  name: string;
  maxBytes: number;
}

/** As the forum's addresses name them. */
export type MessageFolder = 'in' | 'sent';

export interface MessageSummary {
  id: number;
  subject: string;
  /** Who sent it or, for a sent one, who got it. */
  member: UserRef;
  date: Timestamp | null;
  unread: boolean;
  /** The forum's own link to the message. */
  url: string;
}

export interface MessageList {
  messages: MessageSummary[];
  pagination: Pagination;
}

export interface PrivateMessage {
  id: number;
  subject: string;
  date: Timestamp | null;
  author: Pick<PostAuthor, 'id' | 'name' | 'group' | 'avatarUrl'>;
  body: BlockNode[];
  signature: BlockNode[] | null;
  /** The forum's own links. Following the second one deletes the message without asking. */
  replyUrl: string | null;
  deleteUrl: string | null;
}

/** The forum's form for a private message. */
export interface MessageForm extends EditorTools {
  action: string;
  /** What the form sends besides the member's texts and the button. */
  fields: FormField[];
  submit: FormField;
  recipient: PostingField;
  subject: PostingField;
  message: PostingField;
  /** The box for a copy among the sent messages, which the forum leaves empty. */
  keepCopy: FormField | null;
}

export interface SubscribedTopic extends Pick<
  TopicSummary,
  'id' | 'title' | 'lastPostAt' | 'lastPageOffset' | 'unread' | 'firstUnreadUrl'
> {
  /** The forum's number for the subscription itself. */
  subscriptionId: number;
  forumId: number | null;
  sectionName: string;
  lastPosterName: string | null;
}

export interface SubscriptionForm {
  action: string;
  hidden: FormField[];
}

export interface TopicSubscriptions {
  /** Ends the subscriptions that are added to it. */
  form: SubscriptionForm;
  topics: SubscribedTopic[];
}

export interface SubscribedSection extends ForumRef {
  categoryName: string;
  unread: boolean;
  unsubscribeUrl: string;
}

export interface SubscriptionList extends TopicSubscriptions {
  sections: SubscribedSection[];
}

export interface VoteForm {
  action: string;
  hidden: FormField[];
  /** What each button adds to the form when it is pressed. */
  vote: FormField;
  /** Shows the results and gives the vote up for good; null when the form has no such button. */
  nullVote: FormField | null;
}

export interface Poll {
  question: string;
  options: PollOption[];
  totalVotes: number | null;
  /** Null when the viewer cannot vote. */
  voteForm: VoteForm | null;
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
  /** Null when the topic is closed. Guests get the link too, but not the form. */
  replyUrl: string | null;
  /** The forum's link that subscribes the member to the topic. Guests get it too. */
  trackUrl: string | null;
}

export interface SearchOption {
  value: string;
  /** The forum's own text for it. */
  label: string;
}

export interface SearchForum {
  value: string;
  name: string;
  /** 0 is a category. */
  depth: number;
}

/** What a search is made of. The values are those of the forum's own form. */
export interface SearchChoices {
  /** No forum means all of them. */
  forums: string[];
  includeSubforums: boolean;
  searchIn: string;
  resultType: string;
  /** How many days ago; 0 is any date. */
  days: string;
  dayDirection: string;
  sortKey: string;
  sortOrder: string;
}

export interface SearchQuery extends SearchChoices {
  words: string;
  memberName: string;
}

export interface SearchForm {
  action: string;
  hidden: FormField[];
  /** What the form sends when no forum is chosen. */
  allForums: string;
  forums: SearchForum[];
  hasSubforumsOption: boolean;
  searchIn: SearchOption[];
  resultTypes: SearchOption[];
  days: SearchOption[];
  dayDirections: SearchOption[];
  sortKeys: SearchOption[];
  sortOrders: SearchOption[];
  defaults: SearchChoices;
}

export interface SearchPost {
  id: number;
  topicId: number;
  topicTitle: string;
  forum: ForumRef | null;
  author: UserRef | null;
  date: Timestamp | null;
  /** Null when the post has no text of its own. */
  excerpt: string | null;
}

export type SearchResult =
  | { type: 'topic'; topic: TopicSummary; forum: ForumRef | null }
  | { type: 'post'; post: SearchPost };

export interface SearchPage {
  results: SearchResult[];
  pagination: Pagination;
  /** The address of the other pages, without their offset. Null when there are none. */
  pagesUrl: string | null;
}

/** Why the forum answered a search without results. */
export type SearchNotice =
  | { kind: 'nothingFound' }
  /** The number of seconds to wait is null when the forum does not say it. */
  | { kind: 'flood'; seconds: number | null }
  | { kind: 'badWords'; minLength: number }
  | { kind: 'signInNeeded' }
  | { kind: 'message'; text: string };

export interface ProfileActivity {
  postCount: number | null;
  postsPerDay: number | null;
  joined: CalendarDate | null;
  lastPostAt: Timestamp | null;
  mostActiveIn: { forum: ForumRef; postCount: number | null } | null;
  online: boolean | null;
  /** In percent. The forum tells it only to the member and to its staff. */
  warnLevel: number | null;
}

export interface ProfileInformation {
  website: string | null;
  birthday: CalendarDate | null;
  location: string | null;
  interests: string | null;
  gender: string | null;
}

export interface ProfileContact {
  skype: string | null;
  icq: string | null;
  yahoo: string | null;
  msn: string | null;
}

export interface Profile {
  name: string;
  title: string | null;
  group: string | null;
  avatarUrl: string | null;
  activity: ProfileActivity;
  information: ProfileInformation;
  contact: ProfileContact;
  signature: BlockNode[] | null;
  /** The forum's link for writing to the member. Guests get it too, but not the form. */
  messageUrl: string | null;
  /** The forum's link to its form for adding the member to one's contacts. */
  contactUrl: string | null;
  /** The forum's link that searches for the member's last posts. */
  postsSearchUrl: string | null;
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
