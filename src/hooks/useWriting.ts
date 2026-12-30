import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { getDraft, keepDraft } from '@/lib/drafts';

type Fields<D> = Record<keyof D, string | null>;

const isWritten = <D extends Fields<D>>(draft: D, empty: D) =>
  (Object.keys(empty) as (keyof D)[]).some(
    (name) => (draft[name] ?? '').trim() !== (empty[name] ?? '').trim(),
  );

interface Options<D> {
  /** The key of the unsent text. */
  storedAs: string;
  /** The form as the forum has filled it in. */
  empty: D;
  /** Whether the screen has a reason of its own not to be left now. */
  held: boolean;
  /** Whether there is more to lose than the text. */
  hasMore?: boolean;
  /** Runs when the member goes back all the same. */
  onHeldBack?: () => void;
}

/** What the member writes into a form. It is kept until it is sent, and not left without asking. */
export function useWriting<D extends Fields<D>>({
  storedAs,
  empty,
  held,
  hasMore = false,
  onHeldBack,
}: Options<D>) {
  const [draft, setDraft] = useState(() => getDraft<D>(storedAs) ?? empty);
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const [finished, setFinished] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const allowLeaving = usePreventRemove(
    !finished && (held || hasMore || isWritten(draft, empty)),
    ({ repeat }) => {
      if (held) onHeldBack?.();
      else
        setLeave(() => () => {
          setFinished(true);
          repeat();
        });
    },
  );

  return {
    draft,
    change: (changes: Partial<D>) => {
      const next = { ...draft, ...changes };
      setDraft(next);
      keepDraft(storedAs, isWritten(next, empty) ? next : null);
    },
    isMounted: () => mounted.current,
    /** Call once the text was sent. The screen can be left then. */
    finish: () => {
      keepDraft(storedAs, null);
      if (!mounted.current) return;
      setFinished(true);
      allowLeaving();
    },
    /** For a `DiscardDialog`, while the member is asked. */
    discard: leave && {
      onKeep: () => setLeave(null),
      onDiscard: () => {
        keepDraft(storedAs, null);
        leave();
      },
    },
  };
}
