import { useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  Button,
  Dialog,
  HelperText,
  IconButton,
  Portal,
  Surface,
  TextInput,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '@/lib/i18n';

interface Props {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export function Pager({ page, totalPages, onChange }: Props) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const [dialogOpen, setDialogOpen] = useState(false);
  const atStart = page <= 1;
  const atEnd = page >= totalPages;
  return (
    <Surface elevation={2} style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <IconButton
        icon="page-first"
        accessibilityLabel={strings.pager.first}
        disabled={atStart}
        onPress={() => onChange(1)}
      />
      <IconButton
        icon="chevron-left"
        accessibilityLabel={strings.pager.previous}
        disabled={atStart}
        onPress={() => onChange(page - 1)}
      />
      <Button onPress={() => setDialogOpen(true)}>{strings.pager.page(page, totalPages)}</Button>
      <IconButton
        icon="chevron-right"
        accessibilityLabel={strings.pager.next}
        disabled={atEnd}
        onPress={() => onChange(page + 1)}
      />
      <IconButton
        icon="page-last"
        accessibilityLabel={strings.pager.last}
        disabled={atEnd}
        onPress={() => onChange(totalPages)}
      />
      {dialogOpen ? (
        <JumpDialog
          totalPages={totalPages}
          onDismiss={() => setDialogOpen(false)}
          onSubmit={(target) => {
            setDialogOpen(false);
            onChange(target);
          }}
        />
      ) : null}
    </Surface>
  );
}

interface JumpDialogProps {
  totalPages: number;
  onDismiss: () => void;
  onSubmit: (page: number) => void;
}

function JumpDialog({ totalPages, onDismiss, onSubmit }: JumpDialogProps) {
  const strings = useStrings();
  const [text, setText] = useState('');
  const page = /^\d+$/.test(text) ? Number(text) : 0;
  const valid = page >= 1 && page <= totalPages;
  const submit = () => {
    if (valid) onSubmit(page);
  };
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{strings.pager.jumpTitle}</Dialog.Title>
        <Dialog.Content>
          <TextInput
            mode="outlined"
            autoFocus
            keyboardType="number-pad"
            returnKeyType="go"
            label={strings.pager.jumpLabel(totalPages)}
            accessibilityLabel={strings.pager.jumpLabel(totalPages)}
            value={text}
            error={text !== '' && !valid}
            onChangeText={setText}
            onSubmitEditing={submit}
          />
          <HelperText type="error" visible={text !== '' && !valid}>
            {strings.pager.jumpError(totalPages)}
          </HelperText>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{strings.cancel}</Button>
          <Button disabled={!valid} onPress={submit}>
            {strings.pager.go}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly' },
});
