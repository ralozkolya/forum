import type { SearchChoices, SearchForm, SearchNotice, SearchOption } from '@/models/types';

import type { Strings } from './strings';

const ANY_DATE = '0';
const TODAY = '1';

/** Whether "newer" and "older" mean anything. */
export const limitsDate = (days: string) => days !== ANY_DATE;

type OptionSet = Exclude<keyof SearchChoices, 'forums' | 'includeSubforums'>;

function knownLabels({ search, forum, profile }: Strings): Record<OptionSet, Record<string, string>> {
  return {
    searchIn: { posts: search.inPosts, titles: search.inTitles },
    resultType: { topics: forum.topics, posts: profile.posts },
    days: { [ANY_DATE]: search.anyDate, [TODAY]: search.today },
    dayDirection: { newer: search.newer, older: search.older },
    sortKey: {
      last_post: forum.sortKeys.last_post,
      posts: forum.sortKeys.posts,
      starter_name: forum.sortKeys.starter_name,
      forum_id: forum.title,
    },
    sortOrder: { desc: forum.descending, asc: forum.ascending },
  };
}

/** In the app's words, or in the forum's for an option the app does not know. */
export function optionLabel(set: OptionSet, { value, label }: SearchOption, strings: Strings) {
  const known = knownLabels(strings)[set];
  if (Object.hasOwn(known, value)) return known[value];
  return set === 'days' && /^\d+$/.test(value) ? strings.search.daysAgo(Number(value)) : label;
}

/** The names of the options that differ from what the form starts with. */
export function changedOptions(
  { defaults }: SearchForm,
  choices: SearchChoices,
  memberName: string,
  strings: Strings,
): string[] {
  const { search } = strings;
  const differs = (...keys: (keyof SearchChoices)[]) =>
    keys.some((key) => String(choices[key]) !== String(defaults[key]));
  return [
    { changed: memberName.trim() !== '', name: search.memberName },
    { changed: differs('forums', 'includeSubforums'), name: search.forums },
    { changed: differs('searchIn'), name: search.searchIn },
    { changed: differs('resultType'), name: search.resultType },
    { changed: differs('days', 'dayDirection'), name: search.date },
    { changed: differs('sortKey', 'sortOrder'), name: search.sortBy },
  ]
    .filter(({ changed }) => changed)
    .map(({ name }) => name);
}

export function noticeText(notice: SearchNotice, { search }: Strings): string {
  switch (notice.kind) {
    case 'nothingFound':
      return search.nothingFound;
    case 'flood':
      return notice.seconds === null ? search.flood : search.floodWait(notice.seconds);
    case 'badWords':
      return search.badWords(notice.minLength);
    case 'signInNeeded':
      return search.signInNeeded;
    case 'message':
      return notice.text;
  }
}
