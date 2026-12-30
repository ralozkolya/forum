import { Image } from 'expo-image';
import { use } from 'react';
import { Text as NativeText, useWindowDimensions, type TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { usePicture } from '@/hooks/usePicture';
import { readableColor } from '@/lib/color';
import { openLink } from '@/lib/navigation';
import type { InlineNode, TextMarks } from '@/models/types';

import { BodyStyleContext } from './bodyContext';

const LINE_HEIGHT = 1.45;
// An inline image that rises above the text's ascent makes Android take the excess out of the
// line's descent, which clips the letter bottoms on a paragraph's last line. The image is in dp
// and the text in sp, so the size has to follow the font scale as well.
const EMOTICON_EM = 1.1;
// Android sits an inline image on the baseline. Moved down, it is centred on the letters; it
// has to stay within the line's descent, which is about 0.29em.
const EMOTICON_DROP_EM = 0.2;

const clampScale = (scale: number | undefined) => Math.min(2, Math.max(0.75, scale ?? 1));

function markStyle(
  marks: TextMarks,
  fontSize: number,
  background: string,
  inLink: boolean,
): TextStyle {
  const decoration = [marks.underline && 'underline', marks.strike && 'line-through']
    .filter(Boolean)
    .join(' ') as TextStyle['textDecorationLine'];
  const scaledSize = marks.scale && marks.scale !== 1 && fontSize * clampScale(marks.scale);
  const color = inLink ? undefined : readableColor(marks.color, background);
  return {
    ...(marks.bold && { fontWeight: '700' }),
    ...(marks.italic && { fontStyle: 'italic' }),
    ...(decoration && { textDecorationLine: decoration }),
    ...(scaledSize && { fontSize: scaledSize, lineHeight: scaledSize * LINE_HEIGHT }),
    ...(color && { color }),
  };
}

function Emoticon({ code, url, em }: { code: string; url: string; em: number }) {
  const { source, onError } = usePicture(url);
  if (!source) return code;
  const size = Math.round(em * EMOTICON_EM);
  return (
    // expo-image plays animated GIFs; the Image of React Native shows their first frame in Expo Go.
    <Image
      source={source}
      accessibilityLabel={code}
      style={{
        width: size,
        height: size,
        transform: [{ translateY: em * EMOTICON_DROP_EM }],
      }}
      contentFit="contain"
      onError={onError}
    />
  );
}

function InlineRun({ node, inLink = false }: { node: InlineNode; inLink?: boolean }) {
  const { colors } = useTheme();
  const { fontSize } = use(BodyStyleContext);
  const { fontScale } = useWindowDimensions();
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
    case 'emoticon': {
      const scale = clampScale(node.scale);
      const emoticon = <Emoticon code={node.code} url={node.url} em={fontSize * scale * fontScale} />;
      if (scale === 1) return emoticon;
      // The line has to be as high as for text of that size, or the emoticon is clipped.
      const scaledSize = fontSize * scale;
      return (
        <NativeText style={{ fontSize: scaledSize, lineHeight: scaledSize * LINE_HEIGHT }}>
          {emoticon}
        </NativeText>
      );
    }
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
