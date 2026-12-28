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
export const QuoteDepthContext = createContext(0);
