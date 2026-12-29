import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';

export const TOPIC_ID = 900000488;
export const VOTE_URL = `https://forum.ge/?act=Poll&t=${TOPIC_ID}`;
export const NULL_VOTE_BODY = 'nullvote=View+Results+(Null+Vote)';
export const topicPage = (offset = 0) => `https://forum.ge/?showtopic=${TOPIC_ID}&st=${offset}`;

const CHOICE_CELL =
  /<td class='row1' colspan='3'><input type="radio" name="poll_vote" value="(\d+)"[^>]*>([\s\S]*?)<\/td>/g;
const BUTTONS = /<input type='submit' name='submit' value='Vote!'[\s\S]*?(?=<\/div>\s*<\/form>)/;
const NULL_VOTE_BUTTON = /<input type='submit' name='nullvote'[^>]*>/;
const MEMBER_BAR = /<strong>შემოსული ხართ როგორც:[\s\S]*?გასვლა<\/a>/;

function replaceOnce(page: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(page)) throw new Error(`${pattern} is not on the page`);
  return page.replace(pattern, () => replacement);
}

export const formPage = () => fixture('member/topic-poll.html');
export const formPageWithoutNullVote = () => replaceOnce(formPage(), NULL_VOTE_BUTTON, '');

/** Modelled on the results guests get; the page of a member who has voted was never saved. */
export const votedPage = () =>
  replaceOnce(formPage(), BUTTONS, 'You have already voted in this poll').replace(
    CHOICE_CELL,
    (_, value: string, text: string) =>
      `<td class='row1'>${text}</td><td class='row1'> [ <b>${value}</b> ] </td><td class='row1'>&nbsp;[${value}.00%]</td>`,
  );

export const guestPage = () =>
  replaceOnce(votedPage(), MEMBER_BAR, "<a href='https://forum.ge/?act=Login&amp;CODE=00'>x</a>");

interface PollRequest {
  url: string;
  method: string;
  body: string | null;
  credentials: string | undefined;
}

interface Answer {
  status?: number;
  headers?: Record<string, string>;
  html: string;
}

/** Stands in for forum.ge with one topic, whose poll the signed-in member has not voted in. */
export function installPollSite() {
  const site = {
    signedIn: true,
    voted: false,
    countsVotes: true,
    // A vote is answered only once this resolves.
    gate: Promise.resolve(),
    voteError: null as Error | null,
    form: formPage(),
    guest: { html: guestPage() } as Answer,
    challenge: null as ((request: PollRequest) => boolean) | null,
    requests: [] as PollRequest[],
    votes: () => site.requests.filter(({ method }) => method === 'POST'),
    guestRequests: () => site.requests.filter(({ credentials }) => credentials === 'omit'),
  };
  const answer = async (request: PollRequest): Promise<Answer> => {
    if (site.challenge?.(request)) return CHALLENGE_ANSWER;
    if (request.method === 'POST') {
      await site.gate;
      if (site.countsVotes) site.voted = true;
      if (site.voteError) throw site.voteError;
      return { html: '<html>?</html>' };
    }
    if (!request.url.startsWith(`https://forum.ge/?showtopic=${TOPIC_ID}&st=`)) {
      throw new Error(`Unexpected request: ${request.url}`);
    }
    if (request.credentials === 'omit') return site.guest;
    if (!site.signedIn) return { html: guestPage() };
    return { html: site.voted ? votedPage() : site.form };
  };
  const fake = async (url: string, init: { method?: string; body?: string; credentials?: string } = {}) => {
    const request = {
      url,
      method: init.method ?? 'GET',
      body: init.body ?? null,
      credentials: init.credentials,
    };
    site.requests.push(request);
    const { status = 200, headers = {}, html } = await answer(request);
    return {
      ok: status === 200,
      status,
      url,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      text: async () => html,
    };
  };
  globalThis.fetch = fake as unknown as typeof fetch;
  return site;
}
