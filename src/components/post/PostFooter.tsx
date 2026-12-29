import { memo } from 'react';
import { View } from 'react-native';
import { Divider, Text, useTheme } from 'react-native-paper';

import { useDateFormat } from '@/hooks/useDateFormat';
import { formatDateTime } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import type { Post } from '@/models/types';

import { BodyStyleContext } from '../body/bodyContext';
import { PostBody } from '../body/PostBody';
import { Collapsible } from '../Collapsible';
import { cardStyles } from './cardStyles';

const COLLAPSED_SIGNATURE_HEIGHT = 54;
export const SIGNATURE_FONT_SIZE = 12;

interface Props {
  post: Pick<Post, 'edited' | 'signature'>;
}

export const PostFooter = memo(function PostFooter({ post }: Props) {
  const strings = useStrings();
  const format = useDateFormat();
  const { colors } = useTheme();
  const { edited, signature } = post;
  return (
    <View style={[cardStyles.bottom, { backgroundColor: colors.elevation.level1 }]}>
      {edited ? (
        <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
          {strings.topic.edited(
            edited.by,
            edited.date === null ? null : formatDateTime(edited.date, format),
          )}
        </Text>
      ) : null}
      {signature && signature.length > 0 ? (
        <>
          <Divider />
          <BodyStyleContext
            value={{ fontSize: SIGNATURE_FONT_SIZE, color: colors.onSurfaceVariant }}
          >
            <Collapsible
              collapsedHeight={COLLAPSED_SIGNATURE_HEIGHT}
              fadeColor={colors.elevation.level1}
              testID="signature-content"
            >
              <PostBody blocks={signature} />
            </Collapsible>
          </BodyStyleContext>
        </>
      ) : null}
    </View>
  );
});
