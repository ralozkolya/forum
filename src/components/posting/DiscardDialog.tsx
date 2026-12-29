import { Button, Dialog, Portal } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface Props {
  onKeep: () => void;
  onDiscard: () => void;
}

export function DiscardDialog({ onKeep, onDiscard }: Props) {
  const strings = useStrings();
  return (
    <Portal>
      <Dialog visible onDismiss={onKeep}>
        <Dialog.Title>{strings.posting.discardTitle}</Dialog.Title>
        <Dialog.Actions>
          <Button onPress={onDiscard}>{strings.posting.discard}</Button>
          <Button onPress={onKeep}>{strings.posting.keepEditing}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
