import type { ForumErrorKind, TopicSortKey } from '@/models/types';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const en = {
  // For dates. Not the device's locale, which may be neither of the app's languages.
  locale: 'en-US',

  appName: 'Forum',
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  retry: 'Retry',
  refresh: 'Refresh',
  share: 'Share',
  more: 'More options',
  openMenu: 'Open menu',
  github: 'GitHub',
  openInBrowser: 'Open in browser',
  loading: 'Loading',
  showMore: 'Show more',
  showLess: 'Show less',

  errors: {
    not_found: 'This page does not exist or was removed.',
    no_permission: 'This page is not open to guests.',
    site_message: 'The forum returned a message instead of the page.',
    blocked:
      'The forum is asking for a browser check. Tap Verify to complete it here.',
    network: 'Could not reach the forum. Check your connection.',
    http: 'The forum server returned an error.',
    parse: 'This page could not be read. The forum layout may have changed.',
  } satisfies Record<ForumErrorKind, string>,
  unknownError: 'Something went wrong.',
  stillBlocked:
    'The check was passed, but the forum still refuses this app. Open the page in your browser instead.',
  loadMoreFailed: 'Could not load more topics.',
  refreshFailed: 'Could not refresh. Showing the last loaded version.',
  linkFailed: 'Could not open this link.',

  verify: {
    action: 'Verify',
    again: 'Verify again',
    browserNote:
      'This opens the page outside the app. A check passed there does not unblock the app.',
    title: 'Browser check',
    hint: 'Complete the check below. This closes by itself when it is done.',
    loadFailed: 'The check could not be loaded.',
    done: 'Check passed. Reloading.',
  },

  settings: {
    title: 'Settings',
    language: 'Language',
    dateTime: 'Date and time',
    clock24: {
      title: '24-hour clock',
      description: 'Shows 17:30 instead of 5:30 PM.',
    },
    relativeTimes: {
      title: 'Relative times',
      description:
        'Shows recent times as "5 min ago" or "yesterday". When off, the exact date and time is always shown.',
    },
    timeZone: {
      title: 'Time zone',
      device: "Phone's time zone",
      deviceDescription: 'Times are converted to the time zone set on this phone.',
      forum: 'Forum time (Tbilisi)',
      forumDescription:
        'Times are shown as on the forum, in Tbilisi time (UTC+4), wherever you are.',
    },
    privacy: 'Privacy',
    facebookDirectPlay: {
      title: 'Play Facebook videos with one tap',
      description:
        "Loads Facebook's player directly, which lets Facebook store cookies in this app. When off, the player is isolated: it cannot store cookies and needs a second tap to play.",
    },
    autoExpandTweets: {
      title: 'Show tweets automatically',
      description:
        'Loads tweets together with the page, which contacts Twitter for every tweet in a topic. When off, a tweet loads only after you tap it.',
    },
  },

  home: {
    empty: 'No forums to show.',
    topics: (count: string, raw: number) => `${count} ${plural(raw, 'topic', 'topics')}`,
    posts: (count: string, raw: number) => `${count} ${plural(raw, 'post', 'posts')}`,
    redirect: 'Link',
    openLastTopic: (title: string) => `Open topic ${title}`,
  },

  forum: {
    title: 'Forum',
    subforums: 'Subforums',
    pinned: 'Pinned',
    topics: 'Topics',
    empty: 'No topics in this forum.',
    sort: 'Sort topics',
    lastPage: (page: number) => `Open last page (${page})`,
    replies: (count: string) => `${count} replies`,
    views: (count: string) => `${count} views`,
    startedBy: (name: string) => `by ${name}`,
    status: {
      pinned: 'Pinned',
      locked: 'Locked',
      poll: 'Poll',
      moved: 'Moved',
    },
    sortKeys: {
      last_post: 'Last post',
      title: 'Title',
      starter_name: 'Topic starter',
      posts: 'Replies',
      views: 'Views',
      start_date: 'Start date',
      last_poster_name: 'Last poster',
    } satisfies Record<TopicSortKey, string>,
    ascending: 'Ascending',
    descending: 'Descending',
  },

  category: {
    title: 'Category',
  },

  topic: {
    title: 'Topic',
    empty: 'No posts on this page.',
    postNumber: (number: number) => `#${number}`,
    edited: (by: string, date: string | null) =>
      date ? `Edited by ${by} · ${date}` : `Edited by ${by}`,
    votes: (count: string, raw: number) => `${count} ${plural(raw, 'vote', 'votes')}`,
    totalVotes: (count: string) => `Total votes: ${count}`,
    postActions: (number: number) => `Actions for post ${number}`,
  },

  pager: {
    first: 'First page',
    previous: 'Previous page',
    next: 'Next page',
    last: 'Last page',
    page: (page: number, total: number) => `Page ${page} of ${total}`,
    jumpTitle: 'Go to page',
    jumpLabel: (total: number) => `Page (1–${total})`,
    jumpError: (total: number) => `Enter a number from 1 to ${total}`,
    go: 'Go',
  },

  body: {
    spoiler: 'Spoiler',
    quote: 'Quote',
    image: 'Image',
    imageFailed: 'Image failed to load. Tap to open.',
    playVideo: 'Play video',
    videoFailed: 'This video could not be played here.',
    showTweet: 'Show tweet',
    hideTweet: 'Hide tweet',
    tweetFailed: 'This tweet could not be shown here.',
    openEmbed: (host: string) => `Open ${host}`,
  },

  time: {
    justNow: 'just now',
    minutes: (count: number) => `${count} min ago`,
    hours: (count: number) => `${count} h ago`,
    yesterday: 'yesterday',
    am: 'AM',
    pm: 'PM',
  },
};

export type Strings = typeof en;
