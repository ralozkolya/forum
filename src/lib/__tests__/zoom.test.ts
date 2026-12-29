import {
  clampTranslation,
  containedSize,
  dismissDirection,
  isOnImage,
  restingScale,
  zoomAround,
} from '@/lib/zoom';

const container = { width: 400, height: 800 };
const wide = { width: 400, height: 200 };
const centred = { scale: 1, x: 0, y: 0 };

test('fits an image by its tighter axis, up or down', () => {
  expect(containedSize({ width: 2000, height: 1000 }, container)).toEqual(wide);
  expect(containedSize({ width: 10, height: 40 }, container)).toEqual({ width: 200, height: 800 });
});

test('clamps to the image edges and centres an axis that does not fill the viewport', () => {
  expect(clampTranslation({ scale: 2, x: 500, y: 90 }, wide, container)).toEqual({ x: 200, y: 0 });
  expect(clampTranslation({ scale: 2, x: -500, y: -90 }, wide, container)).toEqual({ x: -200, y: 0 });
  expect(clampTranslation({ scale: 5, x: 30, y: -500 }, wide, container)).toEqual({ x: 30, y: -100 });
  expect(clampTranslation({ scale: 1, x: -5, y: 5 }, wide, container)).toEqual({ x: 0, y: 0 });
});

test('zooming keeps the point under the focal point in place', () => {
  const focal = { x: 300, y: 350 };
  const from = { scale: 1.5, x: 20, y: -10 };
  const to = zoomAround(focal, from, 3, container);
  const imagePoint = (t: typeof from) => ({
    x: (focal.x - container.width / 2 - t.x) / t.scale,
    y: (focal.y - container.height / 2 - t.y) / t.scale,
  });
  expect(to.scale).toBe(3);
  expect(imagePoint(to).x).toBeCloseTo(imagePoint(from).x);
  expect(imagePoint(to).y).toBeCloseTo(imagePoint(from).y);
});

test('hit test follows the letterboxed, scaled and moved image', () => {
  expect(isOnImage({ x: 200, y: 499 }, centred, wide, container)).toBe(true);
  expect(isOnImage({ x: 200, y: 501 }, centred, wide, container)).toBe(false);
  expect(isOnImage({ x: 200, y: 501 }, { scale: 2, x: 0, y: 0 }, wide, container)).toBe(true);
  expect(isOnImage({ x: 200, y: 501 }, { scale: 1, x: 0, y: 50 }, wide, container)).toBe(true);
  expect(isOnImage({ x: 200, y: 301 }, { scale: 1, x: 0, y: 50 }, wide, container)).toBe(false);
});

test('a released scale rests between 1 and the maximum', () => {
  expect(restingScale(0.6)).toBe(1);
  expect(restingScale(1.02)).toBe(1);
  expect(restingScale(3)).toBe(3);
  expect(restingScale(9)).toBe(5);
});

test.each([
  ['far enough down', { x: 0, y: 130 }, { x: 0, y: 0 }, 1],
  ['far enough up', { x: 0, y: -130 }, { x: 0, y: 0 }, -1],
  ['too short', { x: 0, y: 100 }, { x: 0, y: 100 }, 0],
  ['short but flung', { x: 0, y: 30 }, { x: 0, y: 1500 }, 1],
  ['flung back', { x: 0, y: 130 }, { x: 0, y: -1500 }, 0],
  ['mostly sideways', { x: 300, y: 130 }, { x: 0, y: 0 }, 0],
  ['flung sideways', { x: 60, y: 30 }, { x: 2000, y: 900 }, 0],
])('drag to dismiss: %s', (_name, translation, velocity, expected) => {
  expect(dismissDirection(translation, velocity)).toBe(expected);
});
