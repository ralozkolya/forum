import { decodeEntities } from '@/parsers/html';

export interface FacebookVideo {
  aspectRatio: number | null;
  posterUrl: string | null;
}

interface Size {
  width: number;
  height: number;
}

const PLUGIN_URL = 'https://www.facebook.com/plugins/video.php';
// The smallest width Facebook documents; its page scales down to a narrower view by itself.
const MIN_PLUGIN_WIDTH = 220;

// No autoplay parameter: phones ignore it, but Facebook then starts the video muted.
export function facebookPluginUrl(videoUrl: string): string {
  return `${PLUGIN_URL}?href=${encodeURIComponent(videoUrl)}&show_text=false&allowfullscreen=true`;
}

export function withPluginWidth(pluginUrl: string, width: number): string {
  return `${pluginUrl}&width=${Math.max(MIN_PLUGIN_WIDTH, Math.round(width))}`;
}

function pluginTarget(url: string): string | null {
  if (!url.startsWith(`${PLUGIN_URL}?`)) return null;
  const target = /[?&]href=([^&#]+)/.exec(url)?.[1];
  try {
    return target ? decodeURIComponent(target) : null;
  } catch {
    return null;
  }
}

// Compares the video, not the text: WebView re-encodes addresses and Facebook may add parameters.
export function isSamePlugin(url: string, pluginUrl: string): boolean {
  const target = pluginTarget(url);
  return target !== null && target === pluginTarget(pluginUrl);
}

function findTags(html: string, name: string): string[] {
  return html.match(new RegExp(`<${name}\\b(?:[^>"']|"[^"]*"|'[^']*')*>`, 'gi')) ?? [];
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag);
  const value = match?.[1] ?? match?.[2];
  return value === undefined ? undefined : decodeEntities(value);
}

function toSize(width: string | undefined, height: string | undefined): Size | null {
  const size = { width: Number(width), height: Number(height) };
  return size.width > 0 && size.height > 0 && Number.isFinite(size.width / size.height)
    ? size
    : null;
}

const tagSize = (tag: string, prefix = '') =>
  toSize(attribute(tag, `${prefix}width`), attribute(tag, `${prefix}height`));

export function parseFacebookVideo(html: string): FacebookVideo {
  const video = findTags(html, 'video')[0] ?? '';
  const rendered = tagSize(video, 'data-video-') ?? tagSize(video);
  const original = toSize(
    /"original_width":(\d+)/.exec(html)?.[1],
    /"original_height":(\d+)/.exec(html)?.[1],
  );
  const size = rendered ?? original;

  // Class names are generated, but the poster is the one image laid out at the video's size.
  const poster = findTags(html, 'img').find((tag) => {
    const image = tagSize(tag);
    return rendered && image?.width === rendered.width && image.height === rendered.height;
  });
  const posterUrl = poster && attribute(poster, 'src');

  return {
    aspectRatio: size && size.width / size.height,
    posterUrl: posterUrl && /^https:\/\//i.test(posterUrl) ? posterUrl : null,
  };
}

const RETRY_MS = 250;
const MAX_ATTEMPTS = 40;

/*
 * Facebook's own handlers hide the play button as soon as they take a click, even while the player
 * is still loading. A button that stays visible means nothing was listening yet, so only then is
 * the click repeated; a repeated click on a playing video would pause it.
 */
export function facebookPlayerScript(fullscreenOn: string, fullscreenOff: string): string {
  return `(function () {
  if (window.__forumPlayer) return;
  window.__forumPlayer = true;

  var style = document.createElement('style');
  style.textContent = 'html, body { margin: 0 !important; background: #000 !important; overflow: hidden !important; }';
  document.documentElement.appendChild(style);

  function reportFullscreen() {
    window.ReactNativeWebView.postMessage(
      document.fullscreenElement ? ${JSON.stringify(fullscreenOn)} : ${JSON.stringify(fullscreenOff)}
    );
  }
  document.addEventListener('fullscreenchange', reportFullscreen);
  document.addEventListener('webkitfullscreenchange', reportFullscreen);

  var attempts = 0;
  var button = null;
  function start() {
    var video = document.querySelector('video');
    if (!button && video && video.parentElement) {
      button = video.parentElement.querySelector('input[type="button"]');
    }
    if (video && button) {
      if (!video.paused || !button.offsetParent) return;
      button.click();
      if (!video.paused || !button.offsetParent) return;
    }
    attempts += 1;
    if (attempts < ${MAX_ATTEMPTS}) setTimeout(start, ${RETRY_MS});
  }
  start();
})();
true;`;
}
