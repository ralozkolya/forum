import type { QueryClient } from '@tanstack/react-query';

import { sendVote, type Vote, type VoteResult } from '@/api/poll';
import type { TopicPage } from '@/models/types';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';

export async function voteAndUpdate(client: QueryClient, vote: Vote): Promise<VoteResult> {
  const result = await sendVote(vote);
  if (result.kind === 'recorded') {
    client.setQueriesData<TopicPage>(
      { queryKey: ['topic', vote.topicId] },
      (page) => page && { ...page, poll: result.poll },
    );
    // After giving the vote up, the results speak for themselves.
    if (vote.ballot !== 'nullVote') snackbarMessage.set(getStrings().topic.voted);
  }
  return result;
}
