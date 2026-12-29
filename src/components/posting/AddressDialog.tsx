import { useState } from 'react';
import { Button, Dialog, HelperText, Portal, TextInput } from 'react-native-paper';

import { webAddress } from '@/lib/bbcode';
import { useStrings } from '@/lib/i18n';

interface Props {
  title: string;
  label: string;
  example?: string;
  onDismiss: () => void;
  onInsert: (address: string) => void;
}

export function AddressDialog({ title, label, example, onDismiss, onInsert }: Props) {
  const strings = useStrings();
  const [input, setInput] = useState('');
  const address = webAddress(input);
  const insert = () => {
    if (address) onInsert(address);
  };
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          <TextInput
            mode="outlined"
            testID="posting-address"
            autoFocus
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            label={label}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={insert}
          />
          {example ? (
            <HelperText type="info">{strings.posting.example(example)}</HelperText>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.cancel}</Button>
          <Button disabled={!address} onPress={insert}>
            {strings.posting.insert}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
