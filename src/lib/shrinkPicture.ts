import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { withTemporaryFile } from './temporaryFile';

interface ShrinkStep {
  /** The most pixels the longer side may have. */
  longSide: number;
  /** Of the JPEG, from 0 to 1. */
  quality: number;
}

export const SHRINK_STEPS: ShrinkStep[] = [
  { longSide: 2560, quality: 0.85 },
  { longSide: 2048, quality: 0.8 },
  { longSide: 1600, quality: 0.75 },
  { longSide: 1280, quality: 0.65 },
  { longSide: 960, quality: 0.5 },
];

/** The first result of the steps that is small enough, or null when none is. */
export async function firstFitting(
  maxBytes: number,
  encode: (step: ShrinkStep) => Promise<Uint8Array>,
): Promise<Uint8Array | null> {
  for (const step of SHRINK_STEPS) {
    const bytes = await encode(step);
    if (bytes.length <= maxBytes) return bytes;
  }
  return null;
}

async function encodeJpeg(uri: string, { longSide, quality }: ShrinkStep): Promise<Uint8Array> {
  // Bounds given here also keep a large photo from being decoded in full.
  const context = ImageManipulator.manipulate(uri, { maxWidth: longSide, maxHeight: longSide });
  try {
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: quality });
      return await withTemporaryFile(new File(saved.uri), (file) => file.bytes());
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** The picture as a JPEG of at most so many bytes, or null when it stays too large. */
export const shrinkPicture = (uri: string, maxBytes: number): Promise<Uint8Array | null> =>
  firstFitting(maxBytes, (step) => encodeJpeg(uri, step));
