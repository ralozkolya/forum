import { load } from 'cheerio/slim';

import { PAUSE_TIKTOK_SCRIPT, parseTiktokMessage, tiktokHtml, tiktokId } from '@/lib/tiktok';

const ORIGIN = 'https://www.tiktok.com';
const message = (type: string, value?: unknown) => ({ 'x-tiktok-player': true, type, value });

test('an id is nothing but digits', () => {
  expect(tiktokId('1234567890123456789')).toBe('1234567890123456789');
  for (const id of [null, '', '12a', '12?x=1', '../12', '12\n']) expect(tiktokId(id)).toBeNull();
});

test.each([
  [true, 1],
  [false, 0],
])('the page frames the player (autoplay: %s)', (autoplay, parameter) => {
  const frame = load(tiktokHtml('12', autoplay))('iframe');
  expect(frame).toHaveLength(1);
  expect(frame.attr('src')).toBe(`${ORIGIN}/player/v1/12?autoplay=${parameter}&rel=0`);
});

test.each([
  [message('onStateChange', 1), 'playing'],
  [message('onStateChange', 2), 'stopped'],
  [message('onStateChange', 0), 'stopped'],
  [message('onStateChange', -1), null],
  [message('onStateChange', 3), null],
  [message('onStateChange', '1'), null],
  [message('onPlayerError', { errorCode: 1001, errorType: 'INVALID_VIDEO' }), 'failed'],
  [message('onPlayerError', { errorCode: 2001, errorType: 'SERVER_ERROR' }), 'failed'],
  [message('onPlayerError', { errorCode: 3001, errorType: 'PLAYBACK_ERROR' }), 'failed'],
  // The video still plays with a tap.
  [message('onPlayerError', { errorCode: 3002, errorType: 'AUTOPLAY_ERROR' }), null],
  [message('onPlayerError', null), null],
  [message('onPlayerReady'), null],
  [{ type: 'onStateChange', value: 1 }, null],
  [null, null],
  [7, null],
])('the message %j means %s', (data, meaning) => {
  expect(parseTiktokMessage(JSON.stringify(data))).toBe(meaning);
});

test('a message that is not JSON is ignored', () => {
  expect(parseTiktokMessage('nonsense')).toBeNull();
});

// Runs the page's own script against a stand-in for the browser.
function run() {
  const player = { postMessage: jest.fn() };
  const sent: string[] = [];
  let receive: (event: object) => void = () => {};
  const browser = {
    ReactNativeWebView: { postMessage: (data: string) => sent.push(data) },
    addEventListener: (_: string, listener: typeof receive) => (receive = listener),
  };
  const page = {
    addEventListener: jest.fn(),
    querySelector: () => ({ contentWindow: player }),
  };
  const script = load(tiktokHtml('12', false))('script').text();
  new Function('window', 'document', script)(browser, page);
  return {
    player,
    sent,
    receive: (data: unknown, source: object = player, origin = ORIGIN) =>
      receive({ data, source, origin }),
    pause: () => new Function('window', PAUSE_TIKTOK_SCRIPT)(browser),
  };
}

test('the page passes on only the messages in use, and only from the player', () => {
  const { sent, receive } = run();
  receive(message('onStateChange', 1));
  receive(message('onPlayerError', { errorCode: 1001 }));
  expect(sent.map(parseTiktokMessage)).toEqual(['playing', 'failed']);
  receive(message('onCurrentTime', { currentTime: 1, duration: 9 }));
  receive(null);
  receive('text');
  receive(message('onStateChange', 1), {});
  receive(message('onStateChange', 1), undefined, 'https://evil.example');
  expect(sent).toHaveLength(2);
});

test('the pause command reaches the player in the documented shape', () => {
  const { player, pause } = run();
  pause();
  expect(player.postMessage).toHaveBeenCalledWith(
    { type: 'pause', 'x-tiktok-player': true },
    ORIGIN,
  );
});
