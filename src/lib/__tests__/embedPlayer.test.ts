import { load } from 'cheerio/slim';

import app from '../../../app.json';
import {
  embedPlayer,
  PLAYER_ORIGIN,
  playerArea,
  playerHtml,
  playerNavigation,
} from '@/lib/embedPlayer';
import { facebookPluginUrl, withPluginWidth } from '@/lib/facebookVideo';
import { buildEmbed } from '@/lib/testing/builders';

const facebook = buildEmbed({
  provider: 'facebook',
  url: 'https://www.facebook.com/watch/?v=12&ref="><script>x</script>',
  videoId: null,
  width: 267,
  height: 476,
});

test('the player identifies itself with the application id', () => {
  expect(PLAYER_ORIGIN).toBe(`https://${app.expo.android.package}`);
});

describe('embedPlayer', () => {
  test('YouTube is always 16:9', () => {
    expect(embedPlayer(buildEmbed({ width: 100, height: 100 }))).toEqual({
      src: 'https://www.youtube-nocookie.com/embed/aB3dE6gH9jK?autoplay=1',
      aspectRatio: 16 / 9,
      thumbnailUrl: 'https://img.youtube.com/vi/aB3dE6gH9jK/hqdefault.jpg',
    });
  });

  test('Facebook gets the encoded target and the shape of the posted frame', () => {
    const player = embedPlayer(facebook);
    const src = new URL(player?.src ?? '');
    expect(src.origin + src.pathname).toBe('https://www.facebook.com/plugins/video.php');
    expect(Object.fromEntries(src.searchParams)).toEqual({
      href: facebook.url,
      show_text: 'false',
      allowfullscreen: 'true',
    });
    expect(player?.aspectRatio).toBe(267 / 476);
    expect(embedPlayer({ ...facebook, height: null })?.aspectRatio).toBe(16 / 9);
  });

  test('anything else has no player', () => {
    expect(embedPlayer({ ...facebook, isVideo: false })).toBeNull();
    expect(embedPlayer(buildEmbed({ videoId: null }))).toBeNull();
    expect(embedPlayer(buildEmbed({ provider: 'twitter' }))).toBeNull();
    expect(embedPlayer(buildEmbed({ provider: 'tiktok', videoId: '12' }))).toBeNull();
    expect(embedPlayer(buildEmbed({ provider: 'other' }))).toBeNull();
  });
});

test('the page holds one frame that sends a Referer, and its address cannot break out', () => {
  const src = 'https://example.com/?a=1&b="><script>x</script>';
  const $ = load(playerHtml({ src, aspectRatio: 0.5 }));
  expect($('iframe')).toHaveLength(1);
  expect($('script')).toHaveLength(1);
  expect($('iframe').attr('src')).toBe(src);
  expect($('iframe').attr('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  expect($('iframe').attr('allowfullscreen')).toBeDefined();
});

test.each([
  ['a box in the shape of the video', { width: 300, height: 600 }, 0.5, 300, 600],
  ['a capped box around a tall video', { width: 360, height: 500 }, 0.5, 250, 500],
  ['a box too tall for the video', { width: 320, height: 400 }, 2, 320, 160],
])('the player fits %s', (_, box, ratio, width, height) => {
  expect(playerArea(box, ratio)).toEqual({ width, height });
});

test.each([
  [`${PLAYER_ORIGIN}/`, undefined, 'allow'],
  ['about:blank', undefined, 'allow'],
  ['https://www.youtube-nocookie.com/embed/x', false, 'allow'],
  ['https://www.youtube.com/watch?v=x', undefined, 'browser'],
  ['https://www.facebook.com/login', true, 'browser'],
  ['https://www.tiktok.com/player/v1/12', false, 'allow'],
  ['https://www.tiktok.com/player/v1/12', undefined, 'browser'],
  ['https://www.tiktok.com/@some.user', undefined, 'browser'],
  ['snssdk1233://aweme/detail/12', undefined, 'block'],
  [`${PLAYER_ORIGIN}.evil.example/`, undefined, 'browser'],
  ['intent://www.youtube.com/#Intent;end', undefined, 'block'],
  ['javascript:alert(1)', true, 'block'],
])('navigation to %s (top frame: %s) is %s', (url, isTopFrame, decision) => {
  expect(playerNavigation(url, isTopFrame)).toBe(decision);
});

test('only the plugin page of the same video may be the top document', () => {
  const page = withPluginWidth(facebookPluginUrl("https://www.facebook.com/reel/12?a='b'"), 300);
  const decide = (url: string) => playerNavigation(url, undefined, page);
  expect(decide(page)).toBe('allow');
  expect(decide(page.replace(/'/g, '%27') + '&locale=ka_GE#x')).toBe('allow');
  expect(playerNavigation(page)).toBe('browser');
  expect(decide(facebookPluginUrl('https://www.facebook.com/reel/13'))).toBe('browser');
  expect(decide('https://www.facebook.com/reel/12')).toBe('browser');
  expect(decide(page.replace('www.facebook.com/plugins', 'evil.example/plugins'))).toBe('browser');
  expect(decide('https://www.facebook.com/plugins/video.php?href=%E0%A4%A')).toBe('browser');
});
