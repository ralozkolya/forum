import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { Card, Icon, MD3DarkTheme, Text, useTheme } from 'react-native-paper';

import { openInBrowser } from '@/lib/navigation';
import { strings } from '@/lib/strings';
import type { BlockNode, EmbedProvider } from '@/models/types';

const PROVIDER_ICONS: Record<EmbedProvider, string> = {
  youtube: 'youtube',
  facebook: 'facebook',
  twitter: 'twitter',
  other: 'web',
};

function hostName(url: string): string {
  return /^(?:https?:)?\/\/(?:www\.)?([^/?#:]+)/i.exec(url)?.[1] ?? url;
}

export function Embed({ node }: { node: Extract<BlockNode, { type: 'embed' }> }) {
  const { provider, url, videoId } = node;
  const { colors } = useTheme();
  const host = hostName(url);
  const isVideo = provider === 'youtube' && videoId !== null;
  return (
    <Card
      mode="outlined"
      accessibilityLabel={isVideo ? strings.body.playVideo : strings.body.openEmbed(host)}
      onPress={() => void openInBrowser(url)}
    >
      {isVideo ? (
        <View style={[styles.thumbnail, { backgroundColor: colors.surfaceVariant }]}>
          <Image
            testID="youtube-thumbnail"
            source={{ uri: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` }}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.play}>
            <Icon source="play" size={36} color={MD3DarkTheme.colors.onSurface} />
          </View>
        </View>
      ) : null}
      <View style={styles.caption}>
        <Icon source={PROVIDER_ICONS[provider]} size={20} color={colors.primary} />
        <Text variant="bodyMedium" numberOfLines={1} style={styles.host}>
          {host}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  thumbnail: {
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  play: { padding: 10, borderRadius: 28, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  host: { flex: 1 },
});
