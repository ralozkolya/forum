import { StyleSheet, View } from 'react-native';
import { ActivityIndicator } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

export function EmbedLoading() {
  const strings = useStrings();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading]}>
      <ActivityIndicator accessibilityLabel={strings.loading} />
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { alignItems: 'center', justifyContent: 'center' },
});
