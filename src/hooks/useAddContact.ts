import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { memberSession } from '@/api/memberSession';
import { addContact } from '@/api/messages';
import { getStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { snackbarMessage, useStore } from '@/lib/store';
import type { UserRef } from '@/models/types';

import { isSameMember } from './useMessageLink';

/** Adds the member to the contacts, or null when there is nothing to offer. */
export function useAddContact(link: string | null, user: UserRef): (() => void) | null {
  const member = useStore(memberSession.store);
  const busy = useRef(false);
  const focused = useRef(false);

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );

  if (!member || !link || isSameMember(member, user)) return null;

  const add = async () => {
    if (busy.current) return;
    busy.current = true;
    const result = await addContact(link);
    busy.current = false;
    const { profile, stillBlocked } = getStrings();
    if (result.kind === 'added') {
      snackbarMessage.set(profile.contactAdded);
    } else if (result.kind === 'refused') {
      snackbarMessage.set(result.message);
    } else if (result.kind === 'blocked' && result.afterVerification) {
      snackbarMessage.set(stillBlocked);
    } else if (result.kind === 'blocked' && focused.current) {
      openVerification(result.url);
    } else {
      snackbarMessage.set(profile.contactFailed);
    }
  };
  return () => void add();
}
