import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useEffect, useRef, useState } from 'react';

import type { IgnoreChange } from '@/api/moderation';
import { browserSession } from '@/api/session';
import { getStrings } from '@/lib/i18n';
import { setIgnoredAndReload } from '@/lib/moderation';
import { openVerification } from '@/lib/navigation';
import { snackbarMessage } from '@/lib/store';

export interface Ignoring {
  /** The id of the member whose change is under way. */
  changing: number | null;
  change: (change: IgnoreChange) => void;
}

export const IgnoringContext = createContext<Ignoring | null>(null);

/** Belongs to the screen, because the list drops a post's rows when they are scrolled far away. */
export function useIgnoring(): Ignoring {
  const queryClient = useQueryClient();
  const [changing, setChanging] = useState<number | null>(null);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);
  const afterCheck = useRef<(() => void) | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      const resume = afterCheck.current;
      afterCheck.current = null;
      resume?.();
    }, []),
  );

  const finish = (message: string | null) => {
    busy.current = false;
    setChanging(null);
    if (message) snackbarMessage.set(message);
  };

  const attempt = async (request: IgnoreChange, resumed = false) => {
    const result = await setIgnoredAndReload(queryClient, request);
    const { moderation, stillBlocked } = getStrings();
    if (result.kind === 'changed') {
      finish(null);
    } else if (result.kind === 'failed' || !mounted.current) {
      finish(moderation.ignoreFailed);
    } else if (result.afterVerification || resumed) {
      finish(stillBlocked);
    } else {
      const checkedBefore = browserSession.verifiedAt();
      afterCheck.current = () => {
        if (browserSession.verifiedAt() === checkedBefore) finish(null);
        else void attempt(request, true);
      };
      openVerification(result.url);
    }
  };

  const change = (request: IgnoreChange) => {
    if (busy.current) return;
    busy.current = true;
    setChanging(request.member.id);
    void attempt(request);
  };

  return { changing, change };
}
