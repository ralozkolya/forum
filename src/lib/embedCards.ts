import { createStore, useStore } from './store';

export interface EmbedCard {
  // The id of the tweet or video at its own site.
  id: string;
  // The place in the topic. The same embed can be on a page twice through quotes, and expanding
  // one card must not resize another one above it.
  key: string;
}

// What the user chose by hand; a card without an entry follows the setting.
const choices = createStore<ReadonlyMap<string, boolean>>(new Map());

export const embedCard = (id: string, path: string): EmbedCard => ({ id, key: `${path}:${id}` });

export function useCardExpanded({ key }: EmbedCard, expandedByDefault: boolean): boolean {
  return useStore(choices).get(key) ?? expandedByDefault;
}

export function setCardExpanded({ key }: EmbedCard, expanded: boolean) {
  choices.set(new Map(choices.get()).set(key, expanded));
}
