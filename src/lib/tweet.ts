import { FULLSCREEN_SCRIPT } from './embedPlayer';
import type { Language } from './settings';

export type TweetTheme = 'light' | 'dark';
export type TweetLanguage = 'en';

export interface TweetOptions {
  theme: TweetTheme;
  language: TweetLanguage;
}

export type TweetMessage =
  | { type: 'height'; height: number }
  // The widget ran but had nothing to show: the tweet is deleted or protected.
  | { type: 'missing' }
  | { type: 'error' };

const LOAD_TIMEOUT_MS = 30_000;
const MAX_HEIGHT = 10_000;

// The widget has no Georgian: https://docs.x.com/x-for-websites/supported-languages
export const TWEET_LANGUAGES: Record<Language, TweetLanguage> = { ka: 'en', en: 'en' };

// Null means the address is not a single tweet and only opens in the browser.
export function tweetId(url: string): string | null {
  const match =
    /^https?:\/\/(?:(?:www|mobile|m)\.)?(?:twitter|x)\.com\/(?:[^?#]*\/)?status(?:es)?\/(\d{1,20})(?=[/?#]|$)/i.exec(
      url,
    );
  return match?.[1] ?? null;
}

// The card has its own spacing, so the widget's inline margins are removed.
export function tweetHtml(id: string, { theme, language }: TweetOptions): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="twitter:widgets:autoload" content="off">
<meta name="twitter:dnt" content="on">
<style>
html, body { margin: 0; background: transparent; overflow: hidden; }
#tweet { display: flow-root; }
#tweet > * { margin-top: 0 !important; margin-bottom: 0 !important; }
</style>
</head>
<body>
<div id="tweet"></div>
<script>
${FULLSCREEN_SCRIPT}
(function () {
  var box = document.getElementById('tweet');
  var settled = false;
  function send(message) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
  function settle() {
    if (settled) return false;
    settled = true;
    clearTimeout(timer);
    return true;
  }
  function fail(type) {
    if (settle()) send({ type: type });
  }
  function report() {
    // In fullscreen the page has the size of the screen, not of the card.
    if (document.fullscreenElement) return;
    var height = Math.ceil(box.getBoundingClientRect().height);
    if (height > 0) send({ type: 'height', height: height });
  }
  function show(element) {
    if (!element) return fail('missing');
    if (!settle()) return;
    new ResizeObserver(report).observe(box);
    document.addEventListener('fullscreenchange', report);
  }
  var timer = setTimeout(function () { fail('error'); }, ${LOAD_TIMEOUT_MS});
  var script = document.createElement('script');
  script.src = 'https://platform.twitter.com/widgets.js';
  script.onerror = function () { fail('error'); };
  script.onload = function () {
    window.twttr.ready(function (twttr) {
      twttr.widgets
        .createTweet('${id.replace(/\D/g, '')}', box, { theme: '${theme}', lang: '${language}', dnt: true })
        .then(show, function () { fail('error'); });
    });
  };
  document.head.appendChild(script);
})();
</script>
</body>
</html>`;
}

// Every frame of the page can post messages, so nothing in them is taken on trust.
export function parseTweetMessage(data: string): TweetMessage | null {
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { type, height } = value as Record<string, unknown>;
  if (type === 'missing' || type === 'error') return { type };
  if (type !== 'height' || typeof height !== 'number') return null;
  return height > 0 && height <= MAX_HEIGHT ? { type, height } : null;
}
