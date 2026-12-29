import { useEffect, useState } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Text, useTheme } from 'react-native-paper';

const LINGER_MS = 1500;
const EDGE = 8;
const HALF_BUTTON = 24;

interface Hint {
  label: string;
  /** Where the button is held, from the left edge of the window. */
  x: number;
  released: boolean;
}

/** For a row of buttons as wide as the window: the name of the one that is held. */
export function useButtonHint() {
  const [hint, setHint] = useState<Hint | null>(null);

  useEffect(() => {
    if (!hint?.released) return;
    const timer = setTimeout(() => setHint(null), LINGER_MS);
    return () => clearTimeout(timer);
  }, [hint]);

  const hide = () => setHint(null);
  const hintProps = (label: string) => ({
    onPressIn: hide,
    onLongPress: ({ nativeEvent }: GestureResponderEvent) =>
      setHint({ label, x: nativeEvent.pageX, released: false }),
    onPressOut: () => setHint((shown) => shown && { ...shown, released: true }),
  });
  return { hint, hide, hintProps };
}

/**
 * Sits on top of its parent. Paper's Tooltip opens below its button whenever the window has room
 * there, and the window does not count the keyboard, which would cover it.
 */
export function ButtonHint({ hint: { label, x } }: { hint: Hint }) {
  const { colors, roundness } = useTheme();
  const { width } = useWindowDimensions();
  // Growing towards the middle keeps it on the screen without measuring it.
  const place =
    x < width / 2
      ? ({ alignItems: 'flex-start', paddingLeft: Math.max(x - HALF_BUTTON, EDGE) } as const)
      : ({ alignItems: 'flex-end', paddingRight: Math.max(width - x - HALF_BUTTON, EDGE) } as const);
  return (
    <View testID="button-hint" pointerEvents="none" style={[styles.row, place]}>
      <View
        style={[
          styles.hint,
          { backgroundColor: colors.inverseSurface, borderRadius: roundness },
        ]}
      >
        <Text variant="labelLarge" numberOfLines={1} style={{ color: colors.inverseOnSurface }}>
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: 'absolute', bottom: '100%', left: 0, right: 0 },
  hint: { paddingHorizontal: 16, paddingVertical: 6, marginBottom: 4 },
});
