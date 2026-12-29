import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useEffect, useRef, useState } from 'react';

import { fetchPollResults, type Ballot, type Vote } from '@/api/poll';
import { browserSession } from '@/api/session';
import { getStrings } from '@/lib/i18n';
import { openVerification } from '@/lib/navigation';
import { voteAndUpdate } from '@/lib/poll';
import { useSetting } from '@/lib/settings';
import { snackbarMessage } from '@/lib/store';
import type { Poll, TopicPage } from '@/models/types';

type Failure = 'voteFailed' | 'nullVoteFailed' | 'stillBlocked';

export interface PollVoting {
  choice: number | null;
  choose: (value: number) => void;
  /** What is being sent. */
  sending: Ballot | null;
  failure: Failure | null;
  submit: (ballot: Ballot) => void;
  /** Whether the user wants to see the results before voting. */
  previews: boolean;
  preview: Poll | null;
  previewFailed: boolean;
}

export const PollVotingContext = createContext<PollVoting | null>(null);

/** Belongs to the screen, because the list drops the poll's row when it is scrolled far away. */
export function usePollVoting(topicId: number, page: TopicPage | undefined): PollVoting {
  const queryClient = useQueryClient();
  const previews = useSetting('pollResultsBeforeVoting');
  const poll = page?.poll ?? null;
  const [choice, setChoice] = useState<number | null>(null);
  const [sending, setSending] = useState<Ballot | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  // Unlike the state, it also stops a second press that comes before the next render.
  const busy = useRef(false);
  const mounted = useRef(false);
  const afterCheck = useRef<(() => void) | null>(null);

  const preview = useQuery({
    queryKey: ['poll-results', topicId],
    queryFn: ({ signal }) => {
      if (!poll) throw new Error('No poll to show the results of');
      return fetchPollResults(topicId, poll, signal);
    },
    enabled: previews && poll !== null && poll.voteForm !== null,
    staleTime: Infinity,
    retry: false,
  });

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

  const finish = (reason: Failure | null) => {
    busy.current = false;
    setSending(null);
    setFailure(reason);
  };

  const attempt = async (vote: Vote) => {
    const result = await voteAndUpdate(queryClient, vote);
    const failed = vote.ballot === 'nullVote' ? 'nullVoteFailed' : 'voteFailed';
    if (result.kind === 'recorded') {
      finish(null);
    } else if (!mounted.current) {
      snackbarMessage.set(getStrings().topic[failed]);
    } else if (result.kind === 'failed') {
      finish(failed);
    } else if (result.afterVerification || vote.resumed) {
      finish('stillBlocked');
    } else {
      const checkedBefore = browserSession.verifiedAt();
      afterCheck.current = () => {
        if (browserSession.verifiedAt() === checkedBefore) finish(null);
        else void attempt({ ...vote, resumed: true });
      };
      openVerification(result.url);
    }
  };

  const submit = (ballot: Ballot) => {
    if (busy.current || !page || !poll?.voteForm) return;
    busy.current = true;
    setSending(ballot);
    setFailure(null);
    void attempt({ topicId, offset: page.pagination.offset, poll, ballot });
  };

  return {
    choice,
    choose: setChoice,
    sending,
    failure,
    submit,
    previews,
    preview: previews ? (preview.data ?? null) : null,
    previewFailed: previews && preview.isError && !preview.isFetching,
  };
}
