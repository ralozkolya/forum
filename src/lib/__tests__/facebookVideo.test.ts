import {
  facebookPlayerScript,
  facebookPluginUrl,
  parseFacebookVideo,
  withPluginWidth,
} from '@/lib/facebookVideo';

const VIDEO = '<video height="889" width="500" class="x" data-video-width="500" data-video-height="889">';
const AVATAR = '<img src="https://cdn.example/avatar.jpg" alt="" style="width:24px;height:24px" />';
const POSTER =
  '<img class="y" src="https://cdn.example/poster.jpg?a=1&amp;b=2" alt="1 > 0" height="889" width="500" />';
const ORIGINAL = '<script>f({"original_height":1280,"original_width":720})</script>';

describe('parseFacebookVideo', () => {
  test('finds the shape and the poster, not the profile picture', () => {
    expect(parseFacebookVideo(AVATAR + VIDEO + POSTER + ORIGINAL)).toEqual({
      aspectRatio: 500 / 889,
      posterUrl: 'https://cdn.example/poster.jpg?a=1&b=2',
    });
  });

  test.each([
    ['nothing', '<html></html>', null, null],
    ['no video tag', AVATAR + POSTER + ORIGINAL, 720 / 1280, null],
    ['a video tag without a size', `<video id="v">${POSTER}${ORIGINAL}`, 720 / 1280, null],
    ['plain size attributes only', '<video width="4" height="2">', 2, null],
    ['a zero size', '<video width="0" height="0">', null, null],
    ['no poster', VIDEO + AVATAR, 500 / 889, null],
    ['an insecure poster', VIDEO + POSTER.replace('https:', 'http:'), 500 / 889, null],
    ['a script as the poster', VIDEO + POSTER.replace('https:', 'javascript:'), 500 / 889, null],
  ])('tolerates %s', (_, html, aspectRatio, posterUrl) => {
    expect(parseFacebookVideo(html)).toEqual({ aspectRatio, posterUrl });
  });
});

test('the width is rounded and never below what Facebook accepts', () => {
  const url = facebookPluginUrl('https://www.facebook.com/reel/1');
  expect(withPluginWidth(url, 281.25)).toBe(`${url}&width=281`);
  expect(withPluginWidth(url, 141.7)).toBe(`${url}&width=220`);
});

describe('facebookPlayerScript', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // `listensAfter` is the number of clicks lost before Facebook's handlers are attached.
  function runScript({ listensAfter = 0, paused = true, hidden = false, found = true } = {}) {
    const listeners: Record<string, () => void> = {};
    const postMessage = jest.fn();
    const button = { offsetParent: hidden ? null : {}, click: jest.fn() };
    button.click.mockImplementation(() => {
      if (button.click.mock.calls.length > listensAfter) button.offsetParent = null;
    });
    const video = { paused, parentElement: { querySelector: () => button } };
    const document = {
      fullscreenElement: null as object | null,
      createElement: () => ({}),
      documentElement: { appendChild: jest.fn() },
      addEventListener: (name: string, listener: () => void) => (listeners[name] = listener),
      querySelector: () => (found ? video : null),
    };
    const window = { ReactNativeWebView: { postMessage } };
    const run = () =>
      new Function('window', 'document', facebookPlayerScript('on', "o'ff"))(window, document);
    run();
    return { button, document, listeners, postMessage, run };
  }

  test('presses play once', () => {
    const { button, run } = runScript();
    run();
    jest.runAllTimers();
    expect(button.click).toHaveBeenCalledTimes(1);
  });

  test('repeats only clicks that nothing was listening to', () => {
    const { button } = runScript({ listensAfter: 3 });
    jest.runAllTimers();
    expect(button.click).toHaveBeenCalledTimes(4);
  });

  test.each([{ paused: false }, { hidden: true }])('leaves a started video alone: %j', (state) => {
    const { button } = runScript(state);
    jest.runAllTimers();
    expect(button.click).not.toHaveBeenCalled();
  });

  test('gives up', () => {
    const { button } = runScript({ listensAfter: Infinity });
    jest.advanceTimersByTime(10_000);
    const clicks = button.click.mock.calls.length;
    jest.advanceTimersByTime(60_000);
    expect(button.click).toHaveBeenCalledTimes(clicks);
    expect(jest.getTimerCount()).toBe(0);
    runScript({ found: false });
    jest.runAllTimers();
  });

  test('reports fullscreen changes', () => {
    const { document, listeners, postMessage } = runScript();
    document.fullscreenElement = {};
    listeners.fullscreenchange();
    document.fullscreenElement = null;
    listeners.webkitfullscreenchange();
    expect(postMessage.mock.calls).toEqual([['on'], ["o'ff"]]);
  });
});
