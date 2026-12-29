import { Button, Dialog, Portal, Text } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface Props {
  name: string;
  onDismiss: () => void;
  onConfirm: () => void;
}

export function IgnoreDialog({ name, onDismiss, onConfirm }: Props) {
  const strings = useStrings();
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{strings.moderation.ignoreConfirmTitle}</Dialog.Title>
        <Dialog.Content>
          <Text variant="bodyMedium">{strings.moderation.ignoreConfirmBody(name)}</Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.cancel}</Button>
          <Button onPress={onConfirm}>{strings.moderation.ignoreConfirm}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
