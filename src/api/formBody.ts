import type { FormField } from '@/models/types';

import { encodeForm } from './auth';

const BUTTONS = ['submit', 'preview', 'save'];

// Half of a character pair, which a length limit can leave behind, cannot be encoded.
const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

// Browsers send line breaks this way.
const cleanInput = (text: string) =>
  text.replace(/\r?\n/g, '\r\n').replace(LONE_SURROGATE, '\ufffd');

/** The body of one of the forum's writing forms: its own fields, the member's texts, the button. */
export function pressedForm(fields: FormField[], written: FormField[], pressed: FormField): string {
  // The button decides what the forum does with the text, so there is exactly one.
  const taken = new Set([...BUTTONS, ...written.map(([name]) => name)]);
  return encodeForm([
    ...fields.filter(([name]) => !taken.has(name)),
    ...written.map(([name, text]): FormField => [name, cleanInput(text)]),
    pressed,
  ]);
}
