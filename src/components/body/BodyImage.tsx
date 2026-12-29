import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';
import { openInBrowser, openLink } from '@/lib/navigation';
import { viewerImageUrl } from '@/lib/store';
import type { BlockNode } from '@/models/types';

interface Size {
  width: number;
  height: number;
}

// Rows unmount while scrolling; remembering sizes stops the list from jumping when they return.
const learnedSizes = new Map<string, Size>();
const SMALL_IMAGE_WIDTH = 200;
const UNKNOWN_RATIO = 16 / 9;
export const MAX_WINDOW_SHARE = 0.7;

export function BodyImage({ node }: { node: Extract<BlockNode, { type: 'image' }> }) {
  const strings = useStrings();
  const { url, linkUrl } = node;
  const { colors, roundness } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [learned, setLearned] = useState(() => learnedSizes.get(url));
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const size: Size | undefined =
    node.width && node.height ? { width: node.width, height: node.height } : learned;

  if (status === 'failed') {
    return (
      <TouchableRipple accessibilityRole="button" onPress={() => void openInBrowser(url)}>
        <View style={styles.failed}>
          <Icon source="image-broken-variant" size={20} color={colors.onSurfaceVariant} />
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {strings.body.imageFailed}
          </Text>
        </View>
      </TouchableRipple>
    );
  }

  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={strings.body.image}
      onPress={() => (linkUrl ? openLink(linkUrl) : viewerImageUrl.set(url))}
      style={{
        width: '100%',
        // Upscaling tiny thumbnails to the full width only makes them blurry.
        maxWidth: size && size.width < SMALL_IMAGE_WIDTH ? size.width : undefined,
        aspectRatio: size ? size.width / size.height : UNKNOWN_RATIO,
        maxHeight: windowHeight * MAX_WINDOW_SHARE,
        borderRadius: roundness,
        overflow: 'hidden',
        backgroundColor: status === 'loading' ? colors.surfaceVariant : 'transparent',
      }}
    >
      <Image
        testID="body-image"
        source={{ uri: url }}
        contentFit="contain"
        style={styles.image}
        onLoad={({ source: { width, height } }) => {
          setStatus('loaded');
          if (width > 0 && height > 0) {
            learnedSizes.set(url, { width, height });
            setLearned({ width, height });
          }
        }}
        onError={() => setStatus('failed')}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  image: { flex: 1 },
  failed: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
});
