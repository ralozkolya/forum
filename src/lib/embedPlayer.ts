import type { BlockNode } from '@/models/types';

import { facebookPlayerScript, facebookPluginUrl, isSamePlugin } from './facebookVideo';

type EmbedNode = Extract<BlockNode, { type: 'embed' }>;

export interface EmbedPlayer {
  src: string;
  aspectRatio: number;
  thumbnailUrl: string | null;
}

interface Size {
  width: number;
  height: number;
}

// YouTube refuses to play for clients without a Referer. For a mobile app it asks for https:// plus
// the application id: https://developers.google.com/youtube/terms/required-minimum-functionality
export const PLAYER_ORIGIN = 'https://ge.forumclient.app';
export const FULLSCREEN_ON = 'fullscreen:on';
export const FULLSCREEN_OFF = 'fullscreen:off';
export const EXIT_FULLSCREEN_SCRIPT = 'document.exitFullscreen(); true;';
export const FACEBOOK_SCRIPT = facebookPlayerScript(FULLSCREEN_ON, FULLSCREEN_OFF);
// For the wrapper pages, whose top document is ours.
export const FULLSCREEN_SCRIPT = `document.addEventListener('fullscreenchange', function () {
  window.ReactNativeWebView.postMessage(
    document.fullscreenElement ? '${FULLSCREEN_ON}' : '${FULLSCREEN_OFF}'
  );
});`;

const DEFAULT_RATIO = 16 / 9;

// Null means the embed has no player that starts with a tap on a placeholder.
export function embedPlayer(node: EmbedNode): EmbedPlayer | null {
  if (!node.isVideo) return null;
  switch (node.provider) {
    case 'youtube':
      if (!node.videoId) return null;
      return {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(node.videoId)}?autoplay=1`,
        aspectRatio: DEFAULT_RATIO,
        thumbnailUrl: `https://img.youtube.com/vi/${encodeURIComponent(node.videoId)}/hqdefault.jpg`,
      };
    case 'facebook':
      return {
        src: facebookPluginUrl(node.url),
        aspectRatio: node.width && node.height ? node.width / node.height : DEFAULT_RATIO,
        thumbnailUrl: null,
      };
    default:
      return null;
  }
}

// A height-capped box is wider than a tall video.
export function playerArea(box: Size, aspectRatio: number): Size {
  const width = Math.min(box.width, box.height * aspectRatio);
  return { width, height: width / aspectRatio };
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

interface PlayerFrame {
  src: string;
  // Null fills the page, for a WebView that already has the video's shape.
  aspectRatio: number | null;
  // Runs after the frame is in the page.
  script?: string;
}

// The frame keeps the video's shape because a height-capped card is wider than a tall video.
export function playerHtml({ src, aspectRatio, script = '' }: PlayerFrame): string {
  const width = aspectRatio ? `min(100vw, calc(100vh * ${aspectRatio}))` : '100vw';
  const height = aspectRatio ? `min(100vh, calc(100vw / ${aspectRatio}))` : '100vh';
  return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
body { display: flex; align-items: center; justify-content: center; }
iframe {
  border: 0;
  width: ${width};
  height: ${height};
}
</style>
</head>
<body>
<iframe src="${escapeAttribute(src)}" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>
<script>
${FULLSCREEN_SCRIPT}
${script}
</script>
</body>
</html>`;
}

export type PlayerNavigation = 'allow' | 'browser' | 'block';

// Android reports no isTopFrame, but it only asks about http(s) loads in the top frame, so a
// missing value means the top frame. pluginUrl is set when that page is the top document itself.
export function playerNavigation(
  url: string,
  isTopFrame?: boolean,
  pluginUrl?: string,
): PlayerNavigation {
  if (isTopFrame === false) return 'allow';
  if (pluginUrl && isSamePlugin(url, pluginUrl)) return 'allow';
  if (url === 'about:blank' || url === PLAYER_ORIGIN || url.startsWith(`${PLAYER_ORIGIN}/`)) {
    return 'allow';
  }
  return /^https?:\/\//i.test(url) ? 'browser' : 'block';
}
