import { setCardExpanded, type EmbedCard } from './embedCards';
import { playerHtml } from './embedPlayer';

// Parameters and messages: https://developers.tiktok.com/doc/embed-player
const TIKTOK_ORIGIN = 'https://www.tiktok.com';
const STATE_ENDED = 0;
const STATE_PLAYING = 1;
const STATE_PAUSED = 2;
// INVALID_VIDEO, SERVER_ERROR and PLAYBACK_ERROR. AUTOPLAY_ERROR (3002) is not one of them: the
// player still works with a tap.
const FATAL_ERRORS: readonly unknown[] = [1001, 2001, 3001];

export const TIKTOK_RATIO = 9 / 16;
export const PAUSE_TIKTOK_SCRIPT = 'window.pauseTiktok(); true;';

export type TiktokMessage = 'playing' | 'stopped' | 'failed';

// Null means the embed has no player here and only opens in the browser.
export function tiktokId(videoId: string | null): string | null {
  return videoId && /^\d+$/.test(videoId) ? videoId : null;
}

// The player reports its position many times a second, so only the messages in use are passed on.
const BRIDGE_SCRIPT = `(function () {
  var player = document.querySelector('iframe').contentWindow;
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.source !== player || event.origin !== '${TIKTOK_ORIGIN}') return;
    if (!data || (data.type !== 'onStateChange' && data.type !== 'onPlayerError')) return;
    window.ReactNativeWebView.postMessage(JSON.stringify(data));
  });
  window.pauseTiktok = function () {
    player.postMessage({ type: 'pause', 'x-tiktok-player': true }, '${TIKTOK_ORIGIN}');
  };
})();`;

export function tiktokHtml(id: string, autoplay: boolean): string {
  return playerHtml({
    // rel=0 limits the suggestions to the same author.
    src: `${TIKTOK_ORIGIN}/player/v1/${id}?autoplay=${autoplay ? 1 : 0}&rel=0`,
    aspectRatio: null,
    script: BRIDGE_SCRIPT,
  });
}

// Every frame of the page can post messages, so nothing in them is taken on trust.
export function parseTiktokMessage(data: string): TiktokMessage | null {
  let message: unknown;
  try {
    message = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof message !== 'object' || message === null) return null;
  const { type, value, 'x-tiktok-player': marked } = message as Record<string, unknown>;
  if (marked !== true) return null;
  if (type === 'onStateChange') {
    if (value === STATE_PLAYING) return 'playing';
    return value === STATE_PAUSED || value === STATE_ENDED ? 'stopped' : null;
  }
  if (type !== 'onPlayerError' || typeof value !== 'object' || value === null) return null;
  return FATAL_ERRORS.includes((value as Record<string, unknown>).errorCode) ? 'failed' : null;
}

// The card just expanded by hand. Only its first player starts by itself, not the ones that
// replace it after the row or the screen comes back.
let autoplayKey: string | null = null;

export function setTiktokExpanded(card: EmbedCard, expanded: boolean) {
  autoplayKey = expanded ? card.key : null;
  setCardExpanded(card, expanded);
}

export const startsByItself = ({ key }: EmbedCard): boolean => autoplayKey === key;

export function forgetAutoplay({ key }: EmbedCard) {
  if (autoplayKey === key) autoplayKey = null;
}
