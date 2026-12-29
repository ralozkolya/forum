import { setCardExpanded, type EmbedCard } from './embedCards';

const heights = new Map<string, number>();
const missing = new Set<string>();

export function setTweetExpanded(card: EmbedCard, expanded: boolean) {
  // Hiding and showing a missing tweet again is how the user retries it.
  missing.delete(card.id);
  setCardExpanded(card, expanded);
}

// Another card of the same tweet gives a good estimate, though a quote is narrower.
export function tweetHeight({ key, id }: EmbedCard): number | undefined {
  return heights.get(key) ?? heights.get(id);
}

export function rememberTweetHeight({ key, id }: EmbedCard, height: number) {
  heights.set(key, height);
  heights.set(id, height);
}

export const isTweetMissing = ({ id }: EmbedCard): boolean => missing.has(id);

export const rememberTweetMissing = ({ id }: EmbedCard) => void missing.add(id);
