import { Button, Dialog, Portal } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface Props {
  onDismiss: () => void;
  onConfirm: () => void;
}

export function DeleteDialog({ onDismiss, onConfirm }: Props) {
  const strings = useStrings();
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{strings.messages.deleteTitle}</Dialog.Title>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.cancel}</Button>
          <Button onPress={onConfirm}>{strings.messages.delete}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
