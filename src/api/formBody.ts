import type { FormField } from '@/models/types';

import { encodeForm } from './auth';

const BUTTONS = ['submit', 'preview', 'save'];

// Half of a character pair, which a length limit can leave behind, cannot be encoded.
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

// Browsers send line breaks this way.
const cleanInput = (text: string) =>
  text.replace(/\r?\n/g, '\r\n').replace(LONE_SURROGATE, '\ufffd');

/** What one of the forum's writing forms sends: its own fields, the member's texts, the button. */
export function pressedFields(
  fields: FormField[],
  written: FormField[],
  pressed: FormField,
): FormField[] {
  // The button decides what the forum does with the text, so there is exactly one.
  const taken = new Set([...BUTTONS, ...written.map(([name]) => name)]);
  return [
    ...fields.filter(([name]) => !taken.has(name)),
    ...written.map(([name, text]): FormField => [name, cleanInput(text)]),
    pressed,
  ];
}

export const pressedForm = (...form: Parameters<typeof pressedFields>): string =>
  encodeForm(pressedFields(...form));

export interface UploadedFile {
  name: string;
  /** The MIME type. */
  type: string;
  bytes: Uint8Array;
}

/** Expo's fetch percent-encodes a file's name, and the forum would get it that way. */
export function plainFileName(name: string): string {
  const [, base, extension] = /^(.*?)(?:\.([^.]*))?$/s.exec(name) ?? [];
  const plainBase = (base ?? '').replace(/[^\w.-]+/g, '_').replace(/^[_.]+|[_.]+$/g, '');
  const plainExtension = (extension ?? '').replace(/[^\w-]+/g, '').toLowerCase();
  return (plainBase || 'file') + (plainExtension && `.${plainExtension}`);
}

export function multipartForm(fields: FormField[], fileField: string, file: UploadedFile): FormData {
  const body = new FormData();
  for (const [name, value] of fields) body.append(name, value);
  const { name, type, bytes } = file;
  // Expo's fetch reads a file part through `bytes()`, and refuses React Native's `{ uri }` parts.
  const part = { name: plainFileName(name), type, bytes: async () => bytes };
  body.append(fileField, part as unknown as Blob);
  return body;
}
