import { Image } from 'expo-image';
import { useCallback, useId, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Card, Icon, IconButton, MD3DarkTheme, Text, useTheme } from 'react-native-paper';

import { useFacebookVideo } from '@/hooks/useFacebookVideo';
import { embedPlayer, type EmbedPlayer } from '@/lib/embedPlayer';
import { useStrings } from '@/lib/i18n';
import { openInBrowser } from '@/lib/navigation';
import { activePlayerId, useStore } from '@/lib/store';
import type { BlockNode, EmbedProvider } from '@/models/types';

import { MAX_WINDOW_SHARE } from './BodyImage';
import { EmbedPlayerView } from './EmbedPlayerView';

type EmbedNode = Extract<BlockNode, { type: 'embed' }>;

const PROVIDER_ICONS: Record<EmbedProvider, string> = {
  youtube: 'youtube',
  facebook: 'facebook',
  twitter: 'twitter',
  other: 'web',
};

// Paper rounds a card by this many times the theme's roundness, and does not clip its content.
const CARD_ROUNDNESS = 3;

function hostName(url: string): string {
  return /^(?:https?:)?\/\/(?:www\.)?([^/?#:]+)/i.exec(url)?.[1] ?? url;
}

export function Embed({ node }: { node: EmbedNode }) {
  const strings = useStrings();
  const player = embedPlayer(node);
  if (player) return <VideoCard node={node} player={player} />;
  return (
    <Card
      mode="outlined"
      accessibilityLabel={strings.body.openEmbed(hostName(node.url))}
      onPress={() => void openInBrowser(node.url)}
    >
      <Caption node={node} />
    </Card>
  );
}

function VideoCard({ node, player: posted }: { node: EmbedNode; player: EmbedPlayer }) {
  const strings = useStrings();
  const { url, provider } = node;
  const { data: video } = useFacebookVideo(url, provider === 'facebook');
  // The forum posts every Facebook video in a landscape frame, whatever its real shape.
  const player: EmbedPlayer = {
    ...posted,
    aspectRatio: video?.aspectRatio ?? posted.aspectRatio,
    thumbnailUrl: video?.posterUrl ?? posted.thumbnailUrl,
  };
  // The same video can be on a page twice through quotes, so the card is identified, not the URL.
  const id = useId();
  const playing = useStore(activePlayerId) === id;
  const { colors, roundness } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const cornerRadius = CARD_ROUNDNESS * roundness;
  const stop = useCallback(() => {
    if (activePlayerId.get() === id) activePlayerId.set(null);
  }, [id]);

  return (
    <Card
      testID="embed-card"
      mode="outlined"
      // A height limit on the box would leave it narrower than the card, so the card is narrowed.
      style={{ maxWidth: windowHeight * MAX_WINDOW_SHARE * player.aspectRatio }}
    >
      <View
        testID="embed-box"
        style={[
          styles.box,
          {
            aspectRatio: player.aspectRatio,
            borderTopLeftRadius: cornerRadius,
            borderTopRightRadius: cornerRadius,
            backgroundColor: colors.surfaceVariant,
          },
        ]}
      >
        {playing ? (
          <EmbedPlayerView player={player} provider={provider} url={url} onStop={stop} />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.body.playVideo}
            onPress={() => activePlayerId.set(id)}
            style={styles.placeholder}
          >
            {player.thumbnailUrl ? (
              <Image
                testID="embed-thumbnail"
                source={{ uri: player.thumbnailUrl }}
                contentFit="cover"
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <View style={styles.play}>
              <Icon source="play" size={36} color={MD3DarkTheme.colors.onSurface} />
            </View>
          </Pressable>
        )}
      </View>
      <Caption node={node}>
        <IconButton
          icon="open-in-new"
          size={20}
          style={styles.open}
          accessibilityLabel={strings.openInBrowser}
          onPress={() => void openInBrowser(url)}
        />
      </Caption>
    </Card>
  );
}

function Caption({ node, children }: { node: EmbedNode; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.caption}>
      <Icon source={PROVIDER_ICONS[node.provider]} size={20} color={colors.primary} />
      <Text variant="bodyMedium" numberOfLines={1} style={styles.host}>
        {hostName(node.url)}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', overflow: 'hidden' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { padding: 10, borderRadius: 28, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  host: { flex: 1 },
  // Keeps the button's full touch area without making the row taller than on other cards.
  open: { margin: -8 },
});
