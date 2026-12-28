import { Image } from 'expo-image';
import { Modal, StyleSheet, View } from 'react-native';
import { IconButton, MD3DarkTheme, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore, viewerImageUrl } from '@/lib/store';
import { strings } from '@/lib/strings';

const close = () => viewerImageUrl.set(null);

export function ImageViewerHost() {
  const url = useStore(viewerImageUrl);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={url !== null}
      animationType="fade"
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.scrim }]}>
        {url ? (
          <Image
            source={{ uri: url }}
            contentFit="contain"
            style={styles.image}
            accessibilityLabel={strings.body.image}
          />
        ) : null}
        <IconButton
          icon="close"
          mode="contained-tonal"
          containerColor={MD3DarkTheme.colors.surfaceVariant}
          iconColor={MD3DarkTheme.colors.onSurface}
          accessibilityLabel={strings.close}
          style={[styles.close, { top: insets.top + 8 }]}
          onPress={close}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  image: { flex: 1 },
  close: { position: 'absolute', right: 8 },
});
