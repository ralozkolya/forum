import { createContext, use } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

/** Shows all posts of an ignored member on the page, as the forum does. */
export const RevealContext = createContext<(memberId: number) => void>(() => {});

export function HiddenPost({ memberId }: { memberId: number }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const reveal = use(RevealContext);
  return (
    <View style={[styles.card, { backgroundColor: colors.elevation.level1 }]}>
      <TouchableRipple
        accessibilityRole="button"
        accessibilityLabel={strings.moderation.hiddenPost}
        style={styles.content}
        onPress={() => reveal(memberId)}
      >
        <>
          <Icon source="eye-off" size={20} color={colors.onSurfaceVariant} />
          <Text variant="bodySmall" style={[styles.text, { color: colors.onSurfaceVariant }]}>
            {strings.moderation.hiddenPost}
          </Text>
        </>
      </TouchableRipple>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 8, marginTop: 8, borderRadius: 12, overflow: 'hidden' },
  content: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 48 },
  text: { flex: 1 },
});
