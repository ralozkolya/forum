import { createContext } from 'react';

export interface BodyStyle {
  fontSize: number;
  // null means the theme's normal text colour.
  color: string | null;
}

export const DEFAULT_FONT_SIZE = 16;
export const BodyStyleContext = createContext<BodyStyle>({
  fontSize: DEFAULT_FONT_SIZE,
  color: null,
});
// Where a block is in the topic, so that a row can find its state again after it was unmounted.
export const BlockPathContext = createContext('');
export const QuoteDepthContext = createContext(0);
