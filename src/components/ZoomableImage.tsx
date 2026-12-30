import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useTheme } from 'react-native-paper';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { usePicture } from '@/hooks/usePicture';
import { useStrings } from '@/lib/i18n';
import {
  clampTranslation,
  containedSize,
  dismissDirection,
  DOUBLE_TAP_SCALE,
  isOnImage,
  isZoomed,
  MAX_SCALE,
  MIN_SCALE,
  restingScale,
  zoomAround,
  type Point,
  type Size,
  type Transform,
} from '@/lib/zoom';

interface Props {
  url: string;
  onDismiss: () => void;
}

type Mode = 'idle' | 'pinch' | 'pan' | 'drag' | 'closing';

const MIN_PINCH_SCALE = 0.5;
const DOUBLE_TAP_DELAY_MS = 250;
const DRAG_START_DISTANCE = 10;
const DRAG_MAX_SIDEWAYS = 20;
const BACKDROP_FADE_DISTANCE = 400;
const DISMISS_DURATION_MS = 200;
// expo-image decodes to the size of its view, so the view is laid out larger and scaled back down
// to keep detail for zooming. Turning downscaling off instead can crash on very large images.
const RENDER_SCALE = DOUBLE_TAP_SCALE;

/** Holds the state of one viewing; mount it with a `key` per image so that every opening resets. */
export function ZoomableImage({ url, onDismiss }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { source, onError } = usePicture(url);
  const container = useSharedValue<Size>({ width: 0, height: 0 });
  const imageSize = useSharedValue<Size | null>(null);
  const mode = useSharedValue<Mode>('idle');
  const scale = useSharedValue(MIN_SCALE);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const dragY = useSharedValue(0);
  const focal = useSharedValue<Point & { pointers: number }>({ x: 0, y: 0, pointers: 0 });

  const current = (): Transform => {
    'worklet';
    return { scale: scale.get(), x: x.get(), y: y.get() };
  };

  const fittedSize = (): Size => {
    'worklet';
    const size = imageSize.get();
    return size ? containedSize(size, container.get()) : container.get();
  };

  const animateTo = (target: Transform) => {
    'worklet';
    const { x: toX, y: toY } = clampTranslation(target, fittedSize(), container.get());
    scale.set(withSpring(target.scale));
    x.set(withSpring(toX));
    y.set(withSpring(toY));
  };

  const settle = () => {
    'worklet';
    mode.set('idle');
    animateTo({ ...current(), scale: restingScale(scale.get()) });
  };

  const holdStill = () => {
    'worklet';
    cancelAnimation(scale);
    cancelAnimation(x);
    cancelAnimation(y);
  };

  const pinch = usePinchGesture({
    testID: 'viewer-pinch',
    onActivate: ({ focalX, focalY, numberOfPointers }) => {
      'worklet';
      if (mode.get() === 'closing') return;
      // The drag's own end handler ignores a drag that the pinch has taken over.
      if (mode.get() === 'drag') dragY.set(withSpring(0));
      mode.set('pinch');
      holdStill();
      focal.set({ x: focalX, y: focalY, pointers: numberOfPointers });
    },
    onUpdate: ({ focalX, focalY, numberOfPointers, scaleChange }) => {
      'worklet';
      if (mode.get() !== 'pinch') return;
      const previous = focal.get();
      const next = { x: focalX, y: focalY };
      const toScale = Math.max(MIN_PINCH_SCALE, Math.min(MAX_SCALE, scale.get() * scaleChange));
      // Lifting one finger moves the focal point to the other one, which is not a movement.
      const anchor = previous.pointers === numberOfPointers ? previous : next;
      const zoomed = zoomAround(anchor, current(), toScale, container.get());
      scale.set(zoomed.scale);
      x.set(zoomed.x + next.x - anchor.x);
      y.set(zoomed.y + next.y - anchor.y);
      focal.set({ ...next, pointers: numberOfPointers });
    },
    onDeactivate: () => {
      'worklet';
      if (mode.get() === 'pinch') settle();
    },
  });

  const pan = usePanGesture({
    testID: 'viewer-pan',
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      if (mode.get() !== 'idle' || !isZoomed(scale.get())) return;
      mode.set('pan');
      holdStill();
    },
    onUpdate: ({ changeX, changeY }) => {
      'worklet';
      if (mode.get() !== 'pan') return;
      const moved = { scale: scale.get(), x: x.get() + changeX, y: y.get() + changeY };
      const clamped = clampTranslation(moved, fittedSize(), container.get());
      x.set(clamped.x);
      y.set(clamped.y);
    },
    onDeactivate: () => {
      'worklet';
      if (mode.get() === 'pan') settle();
    },
  });

  const drag = usePanGesture({
    testID: 'viewer-drag',
    maxPointers: 1,
    activeOffsetY: [-DRAG_START_DISTANCE, DRAG_START_DISTANCE],
    failOffsetX: [-DRAG_MAX_SIDEWAYS, DRAG_MAX_SIDEWAYS],
    onActivate: () => {
      'worklet';
      if (mode.get() !== 'idle' || isZoomed(scale.get())) return;
      mode.set('drag');
      cancelAnimation(dragY);
    },
    onUpdate: ({ changeY }) => {
      'worklet';
      if (mode.get() === 'drag') dragY.set(dragY.get() + changeY);
    },
    onDeactivate: ({ canceled, translationX, velocityX, velocityY }) => {
      'worklet';
      if (mode.get() !== 'drag') return;
      const direction = canceled
        ? 0
        : dismissDirection({ x: translationX, y: dragY.get() }, { x: velocityX, y: velocityY });
      if (direction === 0) {
        mode.set('idle');
        dragY.set(withSpring(0));
        return;
      }
      mode.set('closing');
      dragY.set(
        withTiming(
          direction * container.get().height,
          { duration: DISMISS_DURATION_MS },
          (finished) => {
            'worklet';
            if (finished) scheduleOnRN(onDismiss);
          },
        ),
      );
    },
  });

  const doubleTap = useTapGesture({
    testID: 'viewer-double-tap',
    numberOfTaps: 2,
    maxDelay: DOUBLE_TAP_DELAY_MS,
    onActivate: (point) => {
      'worklet';
      if (mode.get() !== 'idle') return;
      if (isZoomed(scale.get())) {
        animateTo({ scale: MIN_SCALE, x: 0, y: 0 });
      } else if (imageSize.get() && isOnImage(point, current(), fittedSize(), container.get())) {
        animateTo(zoomAround(point, current(), DOUBLE_TAP_SCALE, container.get()));
      }
    },
  });

  const singleTap = useTapGesture({
    testID: 'viewer-tap',
    onActivate: (point) => {
      'worklet';
      if (mode.get() !== 'idle') return;
      if (imageSize.get() && isOnImage(point, current(), fittedSize(), container.get())) return;
      scheduleOnRN(onDismiss);
    },
  });

  const gesture = useCompetingGestures(
    useSimultaneousGestures(pinch, pan, drag),
    useExclusiveGestures(doubleTap, singleTap),
  );

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      Math.abs(dragY.get()),
      [0, BACKDROP_FADE_DISTANCE],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));
  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() + dragY.get() },
      { scale: scale.get() },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      {/* Gesture coordinates are relative to this view, so it must not move with the image. */}
      <View
        testID="viewer-surface"
        collapsable={false}
        style={styles.surface}
        onLayout={({ nativeEvent: { layout } }) =>
          container.set({ width: layout.width, height: layout.height })
        }
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, backdropStyle]}
        />
        <Animated.View testID="viewer-content" style={[StyleSheet.absoluteFill, imageStyle]}>
          <Image
            testID="viewer-image"
            source={source}
            contentFit="contain"
            style={styles.image}
            accessibilityLabel={strings.body.image}
            onLoad={({ source: { width, height } }) => {
              if (width > 0 && height > 0) imageSize.set({ width, height });
            }}
            onError={onError}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  surface: { flex: 1, overflow: 'hidden' },
  image: {
    position: 'absolute',
    width: `${RENDER_SCALE * 100}%`,
    height: `${RENDER_SCALE * 100}%`,
    left: `${(1 - RENDER_SCALE) * 50}%`,
    top: `${(1 - RENDER_SCALE) * 50}%`,
    transform: [{ scale: 1 / RENDER_SCALE }],
  },
});
