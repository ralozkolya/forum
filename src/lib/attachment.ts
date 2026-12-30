import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';

import type { UploadedFile } from '@/api/formBody';

import { shrinkPicture } from './shrinkPicture';

export type AttachmentChoice =
  | { kind: 'chosen'; file: UploadedFile; shrunk: boolean }
  | { kind: 'cancelled' | 'attachmentTooLarge' | 'attachmentUnreadable' };

const SHRINKABLE = /^image\/(?:jpe?g|png|webp)$/i;

/** Lets the member choose a file on the device and reads it into memory. */
export async function chooseAttachment(maxBytes: number): Promise<AttachmentChoice> {
  try {
    // Without the picker's copy in the cache, which Expo Go does not let the app read.
    const { assets } = await getDocumentAsync({ copyToCacheDirectory: false });
    return assets ? await read(assets[0], maxBytes) : { kind: 'cancelled' };
  } catch {
    return { kind: 'attachmentUnreadable' };
  }
}

async function read(
  { uri, name, mimeType, size }: DocumentPickerAsset,
  maxBytes: number,
): Promise<AttachmentChoice> {
  const type = mimeType ?? 'application/octet-stream';
  // Not every source tells the size.
  const whole = size !== undefined && size > maxBytes ? null : await new File(uri).bytes();
  if (whole && whole.length <= maxBytes) {
    return { kind: 'chosen', file: { name, type, bytes: whole }, shrunk: false };
  }
  const bytes = SHRINKABLE.test(type) ? await shrinkPicture(uri, maxBytes) : null;
  if (!bytes) return { kind: 'attachmentTooLarge' };
  const jpeg = { name: `${name.replace(/\.[^.]*$/, '')}.jpg`, type: 'image/jpeg', bytes };
  return { kind: 'chosen', file: jpeg, shrunk: true };
}
