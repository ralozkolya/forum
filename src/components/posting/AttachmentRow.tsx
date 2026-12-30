import { StyleSheet, View } from 'react-native';
import { Icon, IconButton, Text, useTheme } from 'react-native-paper';

import type { UploadedFile } from '@/api/formBody';
import { formatFileSize } from '@/lib/format';
import { useStrings } from '@/lib/i18n';

interface Props {
  file: UploadedFile;
  disabled: boolean;
  onRemove: () => void;
}

export function AttachmentRow({ file, disabled, onRemove }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <View testID="attachment" style={styles.row}>
      <Icon source="paperclip" size={20} color={colors.onSurfaceVariant} />
      <Text variant="bodyMedium" numberOfLines={1} ellipsizeMode="middle" style={styles.name}>
        {file.name}
      </Text>
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        {formatFileSize(file.bytes.length, strings)}
      </Text>
      <IconButton
        icon="close"
        size={20}
        accessibilityLabel={strings.posting.removeAttachment}
        disabled={disabled}
        onPress={onRemove}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1 },
});
