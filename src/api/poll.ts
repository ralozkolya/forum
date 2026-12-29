import type { FormField, Poll } from '@/models/types';
import { parseTopic } from '@/parsers/topic';

import { encodeForm, fetchAnswer, forumAddress, unfinished, type Unfinished } from './auth';
import { fetchPageAsGuest } from './client';
import { fetchTopic } from './index';
import { memberSession } from './memberSession';
import { topicPageUrl, topicUrl } from './urls';

/** The value of an option, or giving the vote up to see the results. */
export type Ballot = number | 'nullVote';

export interface Vote {
  topicId: number;
  /** Of the page the poll was read from. */
  offset: number;
  poll: Poll;
  ballot: Ballot;
  /** An earlier attempt was interrupted, perhaps after the forum had counted it. */
  resumed?: boolean;
}

export type VoteResult = { kind: 'recorded'; poll: Poll } | Unfinished;

const FAILED = { kind: 'failed' } as const;

const hasResults = (poll: Poll) =>
  poll.voteForm === null && poll.options.every(({ votes }) => votes !== null);

function ballotFields({ voteForm, options }: Poll, ballot: Ballot): FormField[] | null {
  if (!voteForm) return null;
  if (ballot === 'nullVote') return voteForm.nullVote && [voteForm.nullVote];
  const isChoice = Number.isInteger(ballot) && options.some(({ value }) => value === ballot);
  return isChoice ? [['poll_vote', String(ballot)], voteForm.vote] : null;
}

function voteRequest(poll: Poll, ballot: Ballot) {
  const { voteForm } = poll;
  const url = voteForm && forumAddress(voteForm.action);
  const fields = ballotFields(poll, ballot);
  return url && fields ? { url, body: encodeForm([...voteForm.hidden, ...fields]) } : null;
}

async function fetchPoll({ topicId, offset }: Vote): Promise<Poll | null> {
  const { poll } = await fetchTopic(topicId, { offset });
  // Guests always see the results, so after a lost session they would pass for a counted vote.
  return memberSession.store.get() ? poll : null;
}

async function send(vote: Vote): Promise<VoteResult> {
  const pageUrl = topicUrl(vote.topicId, vote.offset);
  let { poll } = vote;
  try {
    if (vote.resumed) {
      const current = await fetchPoll(vote);
      if (!current) return FAILED;
      if (hasResults(current)) return { kind: 'recorded', poll: current };
      poll = current;
    }
    const request = voteRequest(poll, vote.ballot);
    if (!request) return FAILED;
    try {
      await fetchAnswer(request.url, undefined, request.body);
    } catch (error) {
      // Any other failure may have come after the forum counted the vote; the page tells.
      const result = unfinished(error, pageUrl);
      if (result.kind === 'blocked') return result;
    }
    const after = await fetchPoll(vote);
    return after && hasResults(after) ? { kind: 'recorded', poll: after } : FAILED;
  } catch (error) {
    return unfinished(error, pageUrl);
  }
}

const running = new Set<number>();

/**
 * Votes for good: the forum has no way to change a vote. The page, not the answer to the form,
 * tells whether it was counted. Fails while another vote in the same topic is under way.
 */
export async function sendVote(vote: Vote): Promise<VoteResult> {
  if (running.has(vote.topicId)) return FAILED;
  running.add(vote.topicId);
  try {
    return await send(vote);
  } finally {
    running.delete(vote.topicId);
  }
}

/** The results as guests see them, because the forum makes a member give up the vote for them. */
export async function fetchPollResults(
  topicId: number,
  poll: Poll,
  signal?: AbortSignal,
): Promise<Poll> {
  const results = parseTopic(await fetchPageAsGuest(topicPageUrl(topicId), signal), 0).poll;
  const matches =
    results !== null &&
    hasResults(results) &&
    results.options.length === poll.options.length &&
    results.options.every(({ text }, index) => text === poll.options[index].text);
  if (!matches) throw new Error('No results for this poll on the page');
  return results;
}
