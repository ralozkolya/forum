import { processColor } from 'react-native';

function luminance(argb: number): number {
  const channel = (shift: number) => {
    const value = ((argb >>> shift) & 0xff) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

const MIN_CONTRAST = 2;

// Drops colours that are invalid or would vanish into the background (black text in dark mode).
export function readableColor(color: string | undefined, background: string): string | undefined {
  if (!color) return undefined;
  const foreground = processColor(color);
  const behind = processColor(background);
  if (typeof foreground !== 'number') return undefined;
  if (typeof behind !== 'number') return color;
  const [light, dark] = [luminance(foreground), luminance(behind)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05) >= MIN_CONTRAST ? color : undefined;
}
