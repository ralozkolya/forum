import { fixture } from '../../../fixtures/load';
import { CHALLENGE_ANSWER } from './forumAccount';

export const TOPIC_ID = 900000488;
export const LIST_URL = 'https://forum.ge/?act=ignore';
export const REPORT_QUERY = `f=28&t=${TOPIC_ID}&p=990000150&st=0`;
export const REPORT_URL = `https://forum.ge/?act=report&${REPORT_QUERY}`;
export const SEND_REPORT_URL = `https://forum.ge/?act=report&send=1&${REPORT_QUERY}`;
export const toggleUrl = (id: number) => `${LIST_URL}&topic=${id}`;

// Wrote the first, the fourth and the sixth post of the topic.
export const AUTHOR = { id: 9000592, name: 'user592' };

const ROW = /<tr align="center">\s*<td class="row1" align="left">[\s\S]*?<\/tr>/;

function replaceOnce(page: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(page)) throw new Error(`${pattern} is not on the page`);
  return page.replace(pattern, () => replacement);
}

export function listPage(ids: number[]): string {
  if (ids.length === 0) return fixture('member/ignored-none.html');
  const page = fixture('member/ignored.html');
  const row = ROW.exec(page)?.[0] ?? '';
  const rows = ids.map((id) =>
    row.replaceAll(String(AUTHOR.id), String(id)).replace(AUTHOR.name, `user${id - 9_000_000}`),
  );
  return replaceOnce(page, ROW, rows.join('\n'));
}

/** A topic as the forum serves it to a member who ignores some others. */
export function topicPage(ignoredIds: number[] = []): string {
  const posts = fixture('member/topic-poll.html')
    .split(/(?=<!--Begin Msg Number )/)
    // The page was saved before the scrubbing knew that these links hold the author's id.
    .map((post) => post.replace(/(act=ignore&topic=)\d+/, `$1${/showuser=(\d+)/.exec(post)?.[1]}`))
    .join('');
  if (ignoredIds.length === 0) return posts;
  const lines = ignoredIds.map(
    (id) =>
      `$(".${id}").hide(); $(".h${id}").show(); $(".h${id}").click(function(){ $(".${id}").show(); $(".h${id}").hide(); });`,
  );
  const script = `<script>\n$=jQuery;\n$(document).ready(function(){\n${lines.join('\n')}\n});\n</script>\n`;
  return replaceOnce(posts, /(?=<div id="dom-target")/, script);
}

export const reportPage = () => fixture('member/report.html');

export const errorPage = (message: string) =>
  `<html><title>ფორუმის შეტყობინება</title><div class="tablefill"><span class='postcolor'>${message}</span></div></html>`;

// Modelled on the forum's other confirmations. The real answer to a report was never seen.
export const reportSentPage = () =>
  "<html><title>Please stand by...</title><table class='tablefill'><tr><td>Thanks, Please wait while we transfer you...</td></tr></table></html>";

interface ModerationRequest {
  url: string;
  method: string;
  body: string | null;
}

interface Answer {
  status?: number;
  headers?: Record<string, string>;
  html: string;
}

/** Stands in for forum.ge with one topic, a member's list of ignored members and a report form. */
export function installModerationSite() {
  const site = {
    ignored: [] as number[],
    savesChanges: true,
    // Changes and reports are answered only once this resolves.
    gate: Promise.resolve(),
    toggleError: null as Error | null,
    list: null as string | null,
    form: reportPage(),
    reportAnswer: { html: reportSentPage() } as Answer | Error,
    challenge: null as ((request: ModerationRequest) => boolean) | null,
    requests: [] as ModerationRequest[],
    toggles: () => site.requests.filter(({ url }) => url.startsWith(`${LIST_URL}&`)),
    reports: () => site.requests.filter(({ method }) => method === 'POST'),
  };
  const answer = async (request: ModerationRequest): Promise<Answer> => {
    const { url, method } = request;
    if (site.challenge?.(request)) return CHALLENGE_ANSWER;
    if (method === 'POST') {
      await site.gate;
      if (url !== SEND_REPORT_URL) throw new Error(`Unexpected form: ${url}`);
      if (site.reportAnswer instanceof Error) throw site.reportAnswer;
      return site.reportAnswer;
    }
    if (url === LIST_URL) return { html: site.list ?? listPage(site.ignored) };
    if (url.startsWith(`${LIST_URL}&topic=`)) {
      await site.gate;
      const id = Number(url.split('topic=')[1]);
      if (site.savesChanges) {
        site.ignored = site.ignored.includes(id)
          ? site.ignored.filter((other) => other !== id)
          : [...site.ignored, id];
      }
      if (site.toggleError) throw site.toggleError;
      return { html: '<html><title>Please stand by...</title></html>' };
    }
    if (url === REPORT_URL) return { html: site.form };
    if (url.startsWith(`https://forum.ge/?showtopic=${TOPIC_ID}&st=`)) {
      return { html: topicPage(site.ignored) };
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const fake = async (url: string, init: { method?: string; body?: string } = {}) => {
    const request = { url, method: init.method ?? 'GET', body: init.body ?? null };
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
