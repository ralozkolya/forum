import { useState } from 'react';

/**
 * The field to open the keyboard for: the first one without a text when the screen opened, or else
 * the last one. Null stands for a field that the form does not have.
 */
export function useFirstEmpty<N extends string>(fields: Record<N, string | null>): N {
  const [name] = useState(() => {
    const names = Object.keys(fields) as N[];
    return names.find((key) => fields[key]?.trim() === '') ?? names[names.length - 1];
  });
  return name;
}
