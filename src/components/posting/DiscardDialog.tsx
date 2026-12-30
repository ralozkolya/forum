import { Button, Dialog, Portal } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface Props {
  title?: string;
  onKeep: () => void;
  onDiscard: () => void;
}

export function DiscardDialog({ title, onKeep, onDiscard }: Props) {
  const strings = useStrings();
  return (
    <Portal>
      <Dialog visible onDismiss={onKeep}>
        <Dialog.Title>{title ?? strings.posting.discardTitle}</Dialog.Title>
        <Dialog.Actions>
          <Button onPress={onDiscard}>{strings.posting.discard}</Button>
          <Button onPress={onKeep}>{strings.posting.keepEditing}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
