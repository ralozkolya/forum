import { Modal, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { IconButton, MD3DarkTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomableImage } from '@/components/ZoomableImage';
import { useStrings } from '@/lib/i18n';
import { useStore, viewerImageUrl } from '@/lib/store';

const close = () => viewerImageUrl.set(null);

export function ImageViewerHost() {
  const strings = useStrings();
  const url = useStore(viewerImageUrl);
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
      {/* A modal is a separate native root, so a root view around the app would not reach it. */}
      <GestureHandlerRootView>
        {url ? <ZoomableImage key={url} url={url} onDismiss={close} /> : null}
        <IconButton
          icon="close"
          mode="contained-tonal"
          containerColor={MD3DarkTheme.colors.surfaceVariant}
          iconColor={MD3DarkTheme.colors.onSurface}
          accessibilityLabel={strings.close}
          style={[styles.close, { top: insets.top + 8 }]}
          onPress={close}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: 8 },
});
