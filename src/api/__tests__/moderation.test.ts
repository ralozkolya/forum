import { MEMBER } from '@/lib/testing/forumAccount';
import {
  AUTHOR,
  errorPage,
  installModerationSite,
  LIST_URL,
  REPORT_URL,
  reportPage,
  SEND_REPORT_URL,
  toggleUrl,
} from '@/lib/testing/moderationSite';
import type { ReportForm } from '@/models/types';
import { parseReportForm } from '@/parsers/moderation';

import { actionUrl } from '../actionUrl';
import { fetchIgnoredMembers, fetchReportForm } from '../index';
import { memberSession } from '../memberSession';
import { sendReport, setIgnored, type IgnoreChange } from '../moderation';
import { browserSession } from '../session';

const realFetch = globalThis.fetch;
const FAILED = { kind: 'failed' };
let site: ReturnType<typeof installModerationSite>;

const change = (overrides: Partial<IgnoreChange> = {}) =>
  setIgnored({ member: AUTHOR, link: toggleUrl(AUTHOR.id), ignored: true, ...overrides });
const urls = () => site.requests.map(({ url }) => url);

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installModerationSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('actionUrl', () => {
  test.each([
    toggleUrl(5),
    'https://forum.ge/?s=0123abcd&act=ignore&topic=5',
    'https://forum.ge/index.php?act=ignore&topic=5',
  ])('accepts %s', (link) => expect(actionUrl(link, 'ignore')).toBe(link));

  test.each([
    'https://example.com/?act=ignore&topic=5',
    'http://forum.ge/?act=ignore&topic=5',
    'https://forum.ge/?act=Msg&topic=5',
    'https://forum.ge/?act=ignore&topic=5&act=Login',
    'https://forum.ge/',
    '',
  ])('refuses %s', (link) => expect(actionUrl(link, 'ignore')).toBeNull());
});

describe('ignoring', () => {
  test('follows the link, and the list tells that it worked', async () => {
    await expect(change()).resolves.toMatchObject({ kind: 'changed', members: [AUTHOR] });
    expect(urls()).toEqual([LIST_URL, toggleUrl(AUTHOR.id), LIST_URL]);
    expect(site.reports()).toEqual([]);
  });

  test('is stopped with the same link', async () => {
    site.ignored = [AUTHOR.id, 9000001];
    const result = await change({ ignored: false });
    expect(result).toMatchObject({ kind: 'changed', members: [{ id: 9000001 }] });
    expect(urls()).toEqual([LIST_URL, toggleUrl(AUTHOR.id), LIST_URL]);
  });

  test('does not follow the link when it would undo what is wanted', async () => {
    site.ignored = [AUTHOR.id];
    await expect(change()).resolves.toMatchObject({ kind: 'changed' });
    site.ignored = [];
    await expect(change({ ignored: false })).resolves.toMatchObject({ kind: 'changed' });
    expect(site.toggles()).toEqual([]);
  });

  test.each([
    `https://example.com/?act=ignore&topic=${AUTHOR.id}`,
    'https://forum.ge/?act=ignore&topic=5',
    `https://forum.ge/?act=Login&CODE=03&topic=${AUTHOR.id}`,
  ])('requests nothing for the link %s', async (link) => {
    await expect(change({ link })).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test('fails when the list has not changed', async () => {
    site.savesChanges = false;
    await expect(change()).resolves.toEqual(FAILED);
    expect(site.toggles()).toHaveLength(1);
  });

  test('leaves it to the list after a lost connection', async () => {
    site.toggleError = new Error('Network request failed');
    await expect(change()).resolves.toMatchObject({ kind: 'changed' });
    expect(site.toggles()).toHaveLength(1);
  });

  test('never sends the browser check to the link', async () => {
    site.challenge = ({ url }) => url === toggleUrl(AUTHOR.id);
    await expect(change()).resolves.toEqual({
      kind: 'blocked',
      url: LIST_URL,
      afterVerification: false,
    });
    expect(site.toggles()).toHaveLength(1);
  });

  test('fails after a lost session', async () => {
    site.list = errorPage('გაიარეთ ავტორიზაცია');
    await expect(change()).resolves.toEqual(FAILED);
    expect(site.toggles()).toEqual([]);
    await expect(fetchIgnoredMembers()).rejects.toMatchObject({ kind: 'site_message' });
  });

  test('happens once at a time for a member', async () => {
    const results = await Promise.all([change(), change()]);
    expect(results.map(({ kind }) => kind)).toEqual(['changed', 'failed']);
    expect(site.toggles()).toHaveLength(1);
  });
});

describe('the report form', () => {
  test('is read from the link of the post', async () => {
    await expect(fetchReportForm(REPORT_URL)).resolves.toMatchObject({ action: SEND_REPORT_URL });
    expect(site.requests).toEqual([{ url: REPORT_URL, method: 'GET', body: null }]);
  });

  test.each([SEND_REPORT_URL, toggleUrl(5), 'https://example.com/?act=report&p=1', ''])(
    'is not looked for at %s',
    async (link) => {
      await expect(fetchReportForm(link)).rejects.toMatchObject({ kind: 'not_found' });
      expect(site.requests).toEqual([]);
    },
  );

  test('is missing from an unknown page', async () => {
    site.form = '<html>?</html>';
    await expect(fetchReportForm(REPORT_URL)).rejects.toMatchObject({ kind: 'parse' });
  });
});

describe('a report', () => {
  const report = (message = 'spam', form: Partial<ReportForm> = {}) =>
    sendReport({ link: REPORT_URL, message, form: { ...parseReportForm(reportPage())!, ...form } });

  test('is the form with the text in it', async () => {
    await expect(report('  სპამი & a+b\nline ')).resolves.toEqual({ kind: 'sent' });
    expect(site.requests).toEqual([
      {
        url: SEND_REPORT_URL,
        method: 'POST',
        body: `message=${encodeURIComponent('სპამი')}+%26+a%2Bb%0D%0Aline`,
      },
    ]);
  });

  test('carries the other fields of the form', async () => {
    await report('spam', { hidden: [['key', 'a b'], ['message', 'x']], messageField: 'message' });
    expect(site.reports()[0].body).toBe('key=a+b&message=spam');
  });

  test.each(['https://example.com/?act=report&send=1', 'http://forum.ge/?act=report', 'https://forum.ge/?act=Post'])(
    'is not sent to %s',
    async (action) => {
      await expect(report('spam', { action })).resolves.toEqual(FAILED);
      expect(site.requests).toEqual([]);
    },
  );

  test('is not sent without a text', async () => {
    await expect(report(' \n ')).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test.each([
    ['an error page', { html: errorPage('შეცდომა') }],
    ['the form again', { html: reportPage() }],
    ['a server error', { status: 500, html: '' }],
    ['a lost connection', new Error('Network request failed')],
  ])('fails on %s and is not repeated', async (_, answer) => {
    site.reportAnswer = answer;
    await expect(report()).resolves.toEqual(FAILED);
    expect(site.requests).toHaveLength(1);
  });

  test('counts as sent when the forum redirects', async () => {
    site.reportAnswer = new Error("Redirect is not allowed when redirect mode is 'error'");
    await expect(report()).resolves.toEqual({ kind: 'sent' });
  });

  test('stopped by a browser check leads back to the form', async () => {
    site.challenge = () => true;
    await expect(report()).resolves.toEqual({
      kind: 'blocked',
      url: REPORT_URL,
      afterVerification: false,
    });
    expect(site.requests).toHaveLength(1);
  });

  test('is refused while the same one is under way', async () => {
    const results = await Promise.all([report(), report()]);
    expect(results.map(({ kind }) => kind)).toEqual(['sent', 'failed']);
    expect(site.reports()).toHaveLength(1);
  });
});
