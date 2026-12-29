export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

// Translations are measured from the centred position, before scaling around the centre.
export interface Transform extends Point {
  scale: number;
}

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
export const DOUBLE_TAP_SCALE = 2.5;
export const DISMISS_DISTANCE = 120;
export const DISMISS_VELOCITY = 800;
// A pinch rarely ends on exactly 1, and a leftover 1.02 would silently disable drag to dismiss.
const ZOOMED_THRESHOLD = 1.05;

export function isZoomed(scale: number): boolean {
  'worklet';
  return scale > ZOOMED_THRESHOLD;
}

export function restingScale(scale: number): number {
  'worklet';
  return isZoomed(scale) ? Math.min(scale, MAX_SCALE) : MIN_SCALE;
}

export function containedSize(image: Size, container: Size): Size {
  'worklet';
  const ratio = Math.min(container.width / image.width, container.height / image.height);
  return { width: image.width * ratio, height: image.height * ratio };
}

function clampAxis(offset: number, scaledLength: number, containerLength: number): number {
  'worklet';
  const limit = (scaledLength - containerLength) / 2;
  return limit > 0 ? Math.max(-limit, Math.min(limit, offset)) : 0;
}

export function clampTranslation(
  { x, y, scale }: Transform,
  fitted: Size,
  container: Size,
): Point {
  'worklet';
  return {
    x: clampAxis(x, fitted.width * scale, container.width),
    y: clampAxis(y, fitted.height * scale, container.height),
  };
}

// Keeps the image point under `focal` in place while the scale changes.
export function zoomAround(
  focal: Point,
  from: Transform,
  toScale: number,
  container: Size,
): Transform {
  'worklet';
  const ratio = toScale / from.scale;
  const focalX = focal.x - container.width / 2;
  const focalY = focal.y - container.height / 2;
  return {
    scale: toScale,
    x: focalX - (focalX - from.x) * ratio,
    y: focalY - (focalY - from.y) * ratio,
  };
}

export function isOnImage(
  point: Point,
  { x, y, scale }: Transform,
  fitted: Size,
  container: Size,
): boolean {
  'worklet';
  return (
    Math.abs(point.x - container.width / 2 - x) <= (fitted.width * scale) / 2 &&
    Math.abs(point.y - container.height / 2 - y) <= (fitted.height * scale) / 2
  );
}

// -1 to dismiss upwards, 1 to dismiss downwards, 0 to stay.
export function dismissDirection(translation: Point, velocity: Point): number {
  'worklet';
  const direction = Math.sign(translation.y);
  if (
    Math.abs(velocity.y) >= DISMISS_VELOCITY &&
    Math.abs(velocity.y) > Math.abs(velocity.x)
  ) {
    // A flick back towards the centre means the user changed their mind.
    return Math.sign(velocity.y) === direction ? direction : 0;
  }
  const isFar =
    Math.abs(translation.y) >= DISMISS_DISTANCE &&
    Math.abs(translation.y) > Math.abs(translation.x);
  return isFar ? direction : 0;
}
