import { load } from 'cheerio/slim';

import { FULLSCREEN_ON, playerNavigation, PLAYER_ORIGIN } from '@/lib/embedPlayer';
import { parseTweetMessage, TWEET_LANGUAGES, tweetHtml, tweetId } from '@/lib/tweet';

test.each([
  ['https://twitter.com/user/status/123?s=20', '123'],
  ['https://x.com/user/status/123', '123'],
  ['http://www.twitter.com/user/statuses/123/', '123'],
  ['https://mobile.twitter.com/user/status/123#m', '123'],
  ['https://m.x.com/user/status/123/photo/1', '123'],
  ['https://x.com/i/web/status/123', '123'],
  ['https://twitter.com/user', null],
  ['https://twitter.com/user/status/', null],
  ['https://twitter.com/user/status/12ab', null],
  ['https://twitter.com/user/status/123456789012345678901', null],
  ['https://twitter.com/search?q=/status/123', null],
  ['https://twitter.com.evil.example/user/status/123', null],
  ['https://evil.example/twitter.com/user/status/123', null],
  ['https://netflix.com/user/status/123', null],
])('the tweet in %s is %s', (url, id) => {
  expect(tweetId(url)).toBe(id);
});

const OPTIONS = { theme: 'dark', language: 'en' } as const;

describe('the page', () => {
  test('passes only digits, the theme and the language to the widget', () => {
    const html = tweetHtml(`12'); alert("x")</script>3`, OPTIONS);
    expect(html).toContain(
      "createTweet('123', box, { theme: 'dark', lang: 'en', dnt: true })",
    );
    expect(html).not.toContain('alert');
    expect(load(html)('script')).toHaveLength(1);
    expect(tweetHtml('123', { ...OPTIONS, theme: 'light' })).toContain("theme: 'light'");
  });

  test("leaves the widget's own margins out of the card", () => {
    expect(load(tweetHtml('123', OPTIONS))('style').text()).toContain(
      '#tweet > * { margin-top: 0 !important; margin-bottom: 0 !important; }',
    );
  });

  test('Georgian falls back to English, which the widget has', () => {
    expect(TWEET_LANGUAGES).toEqual({ ka: 'en', en: 'en' });
  });

  // Runs the page's own script against a stand-in for the browser and the widget library.
  function run(createTweet: () => Promise<unknown>) {
    const sent: unknown[] = [];
    const loader: { src?: string; onload?: () => void; onerror?: () => void } = {};
    const observed: (() => void)[] = [];
    const box = { height: 0, getBoundingClientRect: () => ({ height: box.height }) };
    const page = {
      fullscreenElement: null as object | null,
      getElementById: () => box,
      createElement: () => loader,
      addEventListener: jest.fn(),
      head: { appendChild: jest.fn() },
    };
    const widget = jest.fn(createTweet);
    const library = { widgets: { createTweet: widget } };
    const browser = {
      ReactNativeWebView: { postMessage: (data: string) => sent.push(parseTweetMessage(data)) },
      twttr: { ready: (callback: (twttr: object) => void) => callback(library) },
    };
    class Observer {
      constructor(private callback: () => void) {}
      observe() {
        observed.push(this.callback);
        this.callback();
      }
    }
    const script = load(tweetHtml('123', OPTIONS))('script').text();
    new Function('window', 'document', 'ResizeObserver', script)(browser, page, Observer);
    return { sent, loader, box, page, widget, resize: () => observed.forEach((report) => report()) };
  }
  const flush = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('reports the height of a shown tweet and follows it', async () => {
    const page = run(async () => ({}));
    expect(page.loader.src).toBe('https://platform.twitter.com/widgets.js');
    page.box.height = 320.4;
    page.loader.onload?.();
    await flush();
    page.box.height = 500;
    page.resize();
    page.page.fullscreenElement = {};
    page.box.height = 900;
    page.resize();
    jest.runAllTimers();
    expect(page.widget).toHaveBeenCalledWith('123', page.box, {
      theme: 'dark',
      lang: 'en',
      dnt: true,
    });
    expect(page.sent).toEqual([
      { type: 'height', height: 321 },
      { type: 'height', height: 500 },
    ]);
  });

  test('reports a tweet that the widget did not render', async () => {
    const page = run(async () => undefined);
    page.loader.onload?.();
    await flush();
    jest.runAllTimers();
    expect(page.sent).toEqual([{ type: 'missing' }]);
  });

  test('reports once when the script fails, or when nothing happens in time', () => {
    const failing = run(async () => ({}));
    failing.loader.onerror?.();
    const silent = run(async () => ({}));
    expect(silent.sent).toEqual([]);
    jest.runAllTimers();
    expect(failing.sent).toEqual([{ type: 'error' }]);
    expect(silent.sent).toEqual([{ type: 'error' }]);
  });
});

test.each([
  ['{"type":"height","height":420.5}', { type: 'height', height: 420.5 }],
  ['{"type":"missing","extra":1}', { type: 'missing' }],
  ['{"type":"error"}', { type: 'error' }],
  ['{"type":"height","height":0}', null],
  ['{"type":"height","height":-5}', null],
  ['{"type":"height","height":10001}', null],
  ['{"type":"height","height":1e999}', null],
  ['{"type":"height","height":"400"}', null],
  ['{"type":"height"}', null],
  ['{"type":"other"}', null],
  ['null', null],
  ['400', null],
  [FULLSCREEN_ON, null],
])('the message %s is read as %j', (data, message) => {
  expect(parseTweetMessage(data)).toEqual(message);
});

test.each([
  [`${PLAYER_ORIGIN}/`, 'allow'],
  ['https://twitter.com/user/status/123', 'browser'],
  ['https://x.com/intent/like?tweet_id=123', 'browser'],
  ['twitter://status?id=123', 'block'],
])('a tap in the tweet that leads to %s: %s', (url, decision) => {
  expect(playerNavigation(url)).toBe(decision);
});
