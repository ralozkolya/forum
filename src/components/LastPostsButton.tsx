import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Button } from 'react-native-paper';

import { searchMemberPosts } from '@/api/search';
import { getStrings, useStrings } from '@/lib/i18n';
import { openSearchResults, openVerification } from '@/lib/navigation';
import { noticeText } from '@/lib/searchText';
import { snackbarMessage } from '@/lib/store';

interface Props {
  /** The forum's own link from the member's profile. */
  link: string;
  memberName: string;
}

export function LastPostsButton({ link, memberName }: Props) {
  const { lastPosts } = useStrings().profile;
  const [searching, setSearching] = useState(false);
  // Unlike the state, it also stops a second press that comes before the next render.
  const request = useRef<AbortController | null>(null);

  // An answer that comes after the user has gone elsewhere must not open anything.
  useFocusEffect(useCallback(() => () => request.current?.abort(), []));

  const press = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSearching(true);
    const answer = await searchMemberPosts(link, controller.signal);
    request.current = null;
    setSearching(false);
    if (controller.signal.aborted) return;
    const strings = getStrings();
    if (answer.kind === 'results') {
      openSearchResults(answer.url, memberName);
    } else if (answer.kind === 'blocked') {
      if (answer.afterVerification) snackbarMessage.set(strings.stillBlocked);
      else openVerification(answer.url);
    } else {
      snackbarMessage.set(
        answer.kind === 'failed' ? strings.profile.lastPostsFailed : noticeText(answer, strings),
      );
    }
  };

  return (
    <Button
      mode="outlined"
      icon="text-search"
      loading={searching}
      disabled={searching}
      onPress={() => void press()}
    >
      {lastPosts}
    </Button>
  );
}
