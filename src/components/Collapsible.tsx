import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Button } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface Props {
  collapsedHeight: number;
  testID?: string;
  children: ReactNode;
}

// Content only slightly taller than the limit is shown in full instead of behind a toggle.
const TOLERANCE = 1.3;
const ROUNDING = 1;

export function Collapsible({ collapsedHeight, testID, children }: Props) {
  const strings = useStrings();
  // null until the first measurement decides.
  const [overflows, setOverflows] = useState<boolean | null>(null);
  const [expanded, setExpanded] = useState(false);
  const limit = collapsedHeight * TOLERANCE;
  const clampHeight = overflows === null ? limit : overflows && !expanded ? collapsedHeight : null;

  // A clamped view can report the clamp instead of its natural height, so a clamped measurement
  // only proves anything when it is below the clamp. Trusting it otherwise makes the block flip
  // between collapsed and expanded forever.
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height } = nativeEvent.layout;
    if (clampHeight === null) {
      setOverflows(height > limit);
    } else if (height < clampHeight - ROUNDING) {
      setOverflows(false);
    } else if (overflows === null) {
      setOverflows(true);
    }
  };

  return (
    <View>
      <View style={clampHeight !== null && [styles.clamped, { maxHeight: clampHeight }]}>
        <View testID={testID} onLayout={onLayout}>
          {children}
        </View>
      </View>
      {overflows ? (
        <Button
          compact
          style={styles.toggle}
          labelStyle={styles.toggleLabel}
          onPress={() => setExpanded(!expanded)}
        >
          {expanded ? strings.showLess : strings.showMore}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clamped: { overflow: 'hidden' },
  toggle: { alignSelf: 'flex-start' },
  // The margin makes up for the smaller text, so the button stays 40 high and easy to tap.
  toggleLabel: { fontSize: 12, lineHeight: 16, marginVertical: 12 },
});
