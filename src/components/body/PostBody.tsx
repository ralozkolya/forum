import { memo, use, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';
import type { BlockNode } from '@/models/types';

import { Collapsible } from '../Collapsible';
import { BodyImage } from './BodyImage';
import { BlockPathContext, BodyStyleContext, QuoteDepthContext } from './bodyContext';
import { Embed } from './Embed';
import { Paragraph } from './Paragraph';

const COLLAPSED_QUOTE_HEIGHT = 240;

export const PostBody = memo(function PostBody({ blocks }: { blocks: BlockNode[] }) {
  const path = use(BlockPathContext);
  return (
    <View style={styles.blocks}>
      {blocks.map((block, index) => (
        <BlockPathContext key={index} value={`${path}/${index}`}>
          <Block block={block} />
        </BlockPathContext>
      ))}
    </View>
  );
});

export const Block = memo(function Block({ block }: { block: BlockNode }) {
  switch (block.type) {
    case 'paragraph':
      return <Paragraph nodes={block.children} />;
    case 'image':
      return <BodyImage node={block} />;
    case 'quote':
      return <Quote node={block} />;
    case 'code':
      return <Code text={block.text} />;
    case 'spoiler':
      return <Spoiler node={block} />;
    case 'notice':
      return <Notice blocks={block.children} />;
    case 'embed':
      return <Embed node={block} />;
  }
});

function Quote({ node }: { node: Extract<BlockNode, { type: 'quote' }> }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const depth = use(QuoteDepthContext);
  const header = [node.author, node.date].filter(Boolean).join(' · ');
  const padding = Math.max(4, 12 - depth * 4);
  const body = <PostBody blocks={node.children} />;
  return (
    <View
      style={[
        styles.quote,
        {
          backgroundColor: colors.surfaceVariant,
          borderLeftColor: depth % 2 === 0 ? colors.primary : colors.outline,
          borderLeftWidth: depth === 0 ? 4 : 2,
          paddingLeft: padding,
          paddingRight: depth === 0 ? padding : 0,
        },
      ]}
    >
      <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>
        {header || strings.body.quote}
      </Text>
      <QuoteDepthContext value={depth + 1}>
        {depth === 0 ? (
          <Collapsible
            collapsedHeight={COLLAPSED_QUOTE_HEIGHT}
            fadeColor={colors.surfaceVariant}
            testID="quote-content"
          >
            {body}
          </Collapsible>
        ) : (
          body
        )}
      </QuoteDepthContext>
    </View>
  );
}

function Code({ text }: { text: string }) {
  const { colors, roundness } = useTheme();
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      style={{ backgroundColor: colors.surfaceVariant, borderRadius: roundness }}
      contentContainerStyle={styles.code}
    >
      <Text selectable style={[styles.codeText, { color: colors.onSurfaceVariant }]}>
        {text}
      </Text>
    </ScrollView>
  );
}

function Spoiler({ node }: { node: Extract<BlockNode, { type: 'spoiler' }> }) {
  const strings = useStrings();
  const { colors, roundness } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.box, { borderColor: colors.outlineVariant, borderRadius: roundness }]}>
      <TouchableRipple
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
      >
        <View style={styles.spoilerHeader}>
          <Icon
            source={open ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.onSurfaceVariant}
          />
          <Text variant="labelLarge" style={styles.flex}>
            {node.label || strings.body.spoiler}
          </Text>
        </View>
      </TouchableRipple>
      {open ? (
        <View style={styles.boxContent}>
          <PostBody blocks={node.children} />
        </View>
      ) : null}
    </View>
  );
}

function Notice({ blocks }: { blocks: BlockNode[] }) {
  const { colors, roundness } = useTheme();
  const inherited = use(BodyStyleContext);
  return (
    <View
      style={[
        styles.box,
        styles.boxContent,
        {
          borderColor: colors.tertiary,
          borderRadius: roundness,
          backgroundColor: colors.tertiaryContainer,
        },
      ]}
    >
      <BodyStyleContext value={{ ...inherited, color: colors.onTertiaryContainer }}>
        <PostBody blocks={blocks} />
      </BodyStyleContext>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  blocks: { gap: 8 },
  quote: { paddingVertical: 8, gap: 4 },
  code: { padding: 12 },
  codeText: {
    fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
    fontSize: 13,
    lineHeight: 18,
  },
  box: { borderWidth: 1, overflow: 'hidden' },
  boxContent: { padding: 12 },
  spoilerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
});
