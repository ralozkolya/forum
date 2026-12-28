import { use, useState } from 'react';
import { Image, Text as NativeText, type TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { readableColor } from '@/lib/color';
import { openLink } from '@/lib/navigation';
import type { InlineNode, TextMarks } from '@/models/types';

import { BodyStyleContext } from './bodyContext';

const LINE_HEIGHT = 1.45;

function markStyle(
  marks: TextMarks,
  fontSize: number,
  background: string,
  inLink: boolean,
): TextStyle {
  const decoration = [marks.underline && 'underline', marks.strike && 'line-through']
    .filter(Boolean)
    .join(' ') as TextStyle['textDecorationLine'];
  const scaledSize =
    marks.scale && marks.scale !== 1 && fontSize * Math.min(2, Math.max(0.75, marks.scale));
  const color = inLink ? undefined : readableColor(marks.color, background);
  return {
    ...(marks.bold && { fontWeight: '700' }),
    ...(marks.italic && { fontStyle: 'italic' }),
    ...(decoration && { textDecorationLine: decoration }),
    ...(scaledSize && { fontSize: scaledSize, lineHeight: scaledSize * LINE_HEIGHT }),
    ...(color && { color }),
  };
}

function Emoticon({ code, url, size }: { code: string; url: string; size: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return code;
  return (
    <Image
      source={{ uri: url }}
      accessibilityLabel={code}
      style={{ width: size, height: size }}
      resizeMode="contain"
      onError={() => setFailed(true)}
    />
  );
}

function InlineRun({ node, inLink = false }: { node: InlineNode; inLink?: boolean }) {
  const { colors } = useTheme();
  const { fontSize } = use(BodyStyleContext);
  switch (node.type) {
    case 'text':
      return node.marks ? (
        <NativeText style={markStyle(node.marks, fontSize, colors.surface, inLink)}>
          {node.text}
        </NativeText>
      ) : (
        node.text
      );
    case 'lineBreak':
      return '\n';
    case 'emoticon':
      return <Emoticon code={node.code} url={node.url} size={Math.round(fontSize * 1.25)} />;
    case 'link':
      return (
        <NativeText
          accessibilityRole="link"
          style={{ color: colors.primary, textDecorationLine: 'underline' }}
          onPress={() => openLink(node.href)}
        >
          {node.children.map((child, index) => (
            <InlineRun key={index} node={child} inLink />
          ))}
        </NativeText>
      );
  }
}

export function Paragraph({ nodes }: { nodes: InlineNode[] }) {
  const { colors } = useTheme();
  const { fontSize, color } = use(BodyStyleContext);
  return (
    <Text
      // On Android a selectable Text can swallow taps on nested links.
      selectable={!nodes.some(({ type }) => type === 'link')}
      style={{ fontSize, lineHeight: fontSize * LINE_HEIGHT, color: color ?? colors.onSurface }}
    >
      {nodes.map((node, index) => (
        <InlineRun key={index} node={node} />
      ))}
    </Text>
  );
}
