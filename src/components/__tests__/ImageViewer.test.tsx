import { act, fireEvent, screen } from '@testing-library/react-native';
import { View, type ViewStyle } from 'react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';
import { getAnimatedStyle } from 'react-native-reanimated';

import { viewerImageUrl } from '@/lib/store';
import { renderWithProviders } from '@/lib/testing/render';

const url = 'https://img.example/a.jpg';

beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await act(() => viewerImageUrl.set(null));
  jest.useRealTimers();
});

const settle = () => act(() => jest.advanceTimersByTime(3000));

// A 2:1 image in a 400x800 viewport covers y from 300 to 500.
async function openViewer({ loaded = true } = {}) {
  await renderWithProviders(<View />);
  await act(() => viewerImageUrl.set(url));
  await fireEvent(screen.getByTestId('viewer-surface'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } },
  });
  if (loaded) await loadImage();
}

const loadImage = () =>
  fireEvent(screen.getByTestId('viewer-image'), 'load', {
    nativeEvent: { source: { url, width: 2000, height: 1000 } },
  });

interface GestureSteps {
  begin?: object;
  update?: object;
  end?: object;
}

// Relations between gestures are resolved natively, so each test drives a single recognizer.
async function perform(testID: string, { begin = {}, update, end = update }: GestureSteps) {
  await act(() => {
    const gesture = createGestureController(testID);
    gesture.begin(begin);
    gesture.activate(begin);
    if (update) gesture.update(update);
    gesture.end(end);
  });
  await settle();
}

const tap = (x: number, y: number) => perform('viewer-tap', { begin: { x, y } });
const doubleTap = (x: number, y: number) => perform('viewer-double-tap', { begin: { x, y } });
const move = (testID: string, translationX: number, translationY: number, velocityY = 0) =>
  perform(testID, {
    begin: { translationX: 0, translationY: 0 },
    update: { translationX, translationY, velocityX: 0, velocityY },
  });
const pinch = (scale: number, focalX = 200, focalY = 400) =>
  perform('viewer-pinch', {
    begin: { scale: 1, focalX, focalY },
    update: { scale, focalX, focalY },
  });

// The published types describe the web stub, which takes no arguments.
const animatedStyle = getAnimatedStyle as (component: unknown) => unknown;
const transform = () => {
  const style = animatedStyle(screen.getByTestId('viewer-content')) as ViewStyle;
  return Object.assign({}, ...(style.transform as object[]));
};
const resting = { translateX: 0, translateY: 0, scale: 1 };

test('a tap closes the viewer outside the image only', async () => {
  await openViewer();
  await tap(200, 400);
  expect(viewerImageUrl.get()).toBe(url);
  await tap(200, 100);
  expect(viewerImageUrl.get()).toBeNull();
});

test('a tap anywhere closes the viewer while the image is not loaded', async () => {
  await openViewer({ loaded: false });
  await tap(200, 400);
  expect(viewerImageUrl.get()).toBeNull();
});

test('a vertical drag closes the viewer only past the threshold', async () => {
  await openViewer();
  await move('viewer-drag', 0, 80);
  expect(viewerImageUrl.get()).toBe(url);
  expect(transform()).toEqual(resting);
  await move('viewer-drag', 0, -150);
  expect(viewerImageUrl.get()).toBeNull();
});

test('a short vertical fling closes the viewer', async () => {
  await openViewer();
  await move('viewer-drag', 0, 40, 2000);
  expect(viewerImageUrl.get()).toBeNull();
});

test('double tap zooms towards the point and back', async () => {
  await openViewer();
  await doubleTap(300, 400);
  expect(transform()).toEqual({ translateX: -150, translateY: 0, scale: 2.5 });
  await doubleTap(10, 10);
  expect(transform()).toEqual(resting);
});

test('a zoomed image pans within its edges and cannot be dragged away', async () => {
  await openViewer();
  await doubleTap(200, 400);
  await move('viewer-drag', 0, 300);
  expect(viewerImageUrl.get()).toBe(url);
  await move('viewer-pan', 1000, 50);
  expect(transform()).toEqual({ translateX: 300, translateY: 0, scale: 2.5 });
});

test('pinching scales up to the limit and springs back from below 1', async () => {
  await openViewer();
  await pinch(20);
  expect(transform()).toEqual({ translateX: 0, translateY: 0, scale: 5 });
  await pinch(0.01);
  expect(transform()).toEqual(resting);
});

test('lifting one finger of a pinch does not move the image', async () => {
  await openViewer();
  await act(() => {
    const gesture = createGestureController('viewer-pinch');
    const centre = { focalX: 200, focalY: 400 };
    gesture.begin({ scale: 1, ...centre });
    gesture.activate({ scale: 1, ...centre });
    gesture.update({ scale: 3, ...centre });
    gesture.update({ scale: 3, focalX: 300, focalY: 400, numberOfPointers: 1 });
    gesture.end();
  });
  await settle();
  expect(transform()).toEqual({ translateX: 0, translateY: 0, scale: 3 });
});

test('a new image starts unzoomed', async () => {
  await openViewer();
  await doubleTap(200, 400);
  await act(() => viewerImageUrl.set('https://img.example/b.jpg'));
  await settle();
  expect(transform()).toEqual(resting);
});
