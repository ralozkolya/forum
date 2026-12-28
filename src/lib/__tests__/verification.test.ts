import { load } from 'cheerio/slim';

import { BROWSER_USER_AGENT, CHALLENGE, pageReport } from '@/lib/testing/mockWebView';
import { classifyPage, PAGE_REPORT_SCRIPT, verificationUrl } from '@/lib/verification';

import { fixture } from '../../../fixtures/load';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const ORIGIN = 'https://forum.ge';

function runScript(html: string, href = 'https://forum.ge/') {
  const $ = load(html);
  const postMessage = jest.fn();
  const run = new Function('window', 'document', 'location', 'navigator', PAGE_REPORT_SCRIPT);
  run(
    { ReactNativeWebView: { postMessage } },
    { title: $('title').text(), querySelector: (selector: string) => $(selector).get(0) ?? null },
    { href },
    { userAgent: BROWSER_USER_AGENT },
  );
  return postMessage.mock.calls[0][0] as string;
}

const CHALLENGE_PAGE =
  '<title>Just a moment...</title><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script>';

test.each([
  ['a challenge page', CHALLENGE_PAGE, 'challenge'],
  ['a challenge page with a translated title', CHALLENGE_PAGE.replace('Just a moment', 'x'), 'challenge'],
  ['a server error page', '<title>502 Bad Gateway</title>', 'other'],
])('the injected script and the classification recognise %s', (_, html, kind) => {
  expect(classifyPage(runScript(html), ORIGIN)).toEqual({ kind });
});

// These saved pages contain Cloudflare's script although no check was asked for.
test.each(['home/home.html', 'topic/short.html', 'topic/invalid.html', 'forum/f45.html'])(
  'the injected script and the classification recognise the forum page %s',
  (name) => {
    expect(fixture(name)).toContain('/cdn-cgi/challenge-platform/');
    expect(classifyPage(runScript(fixture(name)), ORIGIN)).toEqual({
      kind: 'forum',
      userAgent: BROWSER_USER_AGENT,
    });
  },
);

test('the injected script survives a page without the bridge and reads no cookies', () => {
  const run = new Function('window', 'document', 'location', 'navigator', PAGE_REPORT_SCRIPT);
  expect(() => run({}, {}, {}, {})).not.toThrow();
  expect(PAGE_REPORT_SCRIPT).not.toMatch(/cookie|innerHTML|textContent/i);
  expect(PAGE_REPORT_SCRIPT.trimEnd().endsWith('true;')).toBe(true);
});

test('a page with the challenge title is a challenge whatever else it claims', () => {
  expect(classifyPage(pageReport({ ...CHALLENGE, forum: true }), ORIGIN)).toEqual({ kind: 'challenge' });
});

test.each<[string, unknown, unknown]>([
  ['a foreign page', pageReport({ href: 'https://example.com/' }), ORIGIN],
  ['a foreign sender claiming to be the forum', pageReport(), 'https://ads.example.com'],
  ['a lookalike host', pageReport({ href: 'https://forum.ge.example.com/' }), ORIGIN],
  ['credentials in the address', pageReport({ href: 'https://forum.ge@example.com/' }), ORIGIN],
  ['plain http', pageReport({ href: 'http://forum.ge/' }), ORIGIN],
  ['no sender', pageReport(), undefined],
  ['text that is not JSON', 'hello', ORIGIN],
  ['JSON that is not an object', 'null', ORIGIN],
  ['a non-string message', { href: ORIGIN }, ORIGIN],
  ['wrong types', pageReport({ forum: 'yes' }), ORIGIN],
  ['a missing title', pageReport({ title: undefined }), ORIGIN],
  ['an oversized title', pageReport({ title: 'x'.repeat(201) }), ORIGIN],
  ['an oversized User-Agent', pageReport({ userAgent: 'x'.repeat(513) }), ORIGIN],
  ['a User-Agent with a line break', pageReport({ userAgent: 'a\nb: c' }), ORIGIN],
  ['an oversized message', pageReport({ extra: 'x'.repeat(5000) }), ORIGIN],
])('ignores %s', (_, data, sender) => {
  expect(classifyPage(data, sender)).toEqual({ kind: 'ignored' });
});

test.each<[unknown, string]>([
  ['https://forum.ge/?showtopic=5&st=0', 'https://forum.ge/?showtopic=5&st=0'],
  ['https://forum.ge/?act=Search', 'https://forum.ge/'],
  ['https://forum.ge/?showtopic=5&view=getlastpost', 'https://forum.ge/'],
  ['https://example.com/', 'https://forum.ge/'],
  ['javascript:alert(1)', 'https://forum.ge/'],
  [undefined, 'https://forum.ge/'],
])('for %s the check starts at %s', (requested, start) => {
  expect(verificationUrl(requested)).toBe(start);
});
