import { createStore, useStore } from './store';

export interface TweetCard {
  tweetId: string;
  // The place in the topic. The same tweet can be on a page twice through quotes, and expanding
  // one card must not resize another one above it.
  key: string;
}

// What the user chose by hand; a card without an entry follows the setting.
const choices = createStore<ReadonlyMap<string, boolean>>(new Map());
const heights = new Map<string, number>();
const missing = new Set<string>();

export const tweetCard = (tweetId: string, path: string): TweetCard => ({
  tweetId,
  key: `${path}:${tweetId}`,
});

export function useTweetExpanded({ key }: TweetCard, expandedByDefault: boolean): boolean {
  return useStore(choices).get(key) ?? expandedByDefault;
}

export function setTweetExpanded({ key, tweetId }: TweetCard, expanded: boolean) {
  // Hiding and showing a missing tweet again is how the user retries it.
  missing.delete(tweetId);
  choices.set(new Map(choices.get()).set(key, expanded));
}

// Another card of the same tweet gives a good estimate, though a quote is narrower.
export function tweetHeight({ key, tweetId }: TweetCard): number | undefined {
  return heights.get(key) ?? heights.get(tweetId);
}

export function rememberTweetHeight({ key, tweetId }: TweetCard, height: number) {
  heights.set(key, height);
  heights.set(tweetId, height);
}

export const isTweetMissing = ({ tweetId }: TweetCard): boolean => missing.has(tweetId);

export const rememberTweetMissing = ({ tweetId }: TweetCard) => void missing.add(tweetId);
