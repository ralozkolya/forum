import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';
import { openInBrowser } from '@/lib/navigation';

interface Props {
  message: string;
  url: string;
  style?: StyleProp<ViewStyle>;
}

export function EmbedFailure({ message, url, style }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <View style={[styles.failed, style]}>
      <Text variant="bodyMedium" style={[styles.message, { color: colors.onSurfaceVariant }]}>
        {message}
      </Text>
      <Button onPress={() => void openInBrowser(url)}>{strings.openInBrowser}</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 16 },
  message: { textAlign: 'center' },
});
