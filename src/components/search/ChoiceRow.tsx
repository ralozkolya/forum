import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, List, Portal, RadioButton } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

export interface Choice {
  value: string;
  label: string;
}

interface Props {
  title: string;
  choices: Choice[];
  value: string;
  onChange: (value: string) => void;
}

/** Shows what is chosen, and all the choices in a dialog. */
export function ChoiceRow({ title, choices, value, onChange }: Props) {
  const strings = useStrings();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <List.Item
        title={title}
        description={choices.find((choice) => choice.value === value)?.label}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        right={(props) => <List.Icon {...props} icon="menu-down" />}
      />
      {open ? (
        <Portal>
          <Dialog visible onDismiss={close}>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.ScrollArea style={styles.area}>
              <ScrollView>
                {choices.map((choice) => (
                  <RadioButton.Item
                    key={choice.value}
                    value={choice.value}
                    label={choice.label}
                    status={choice.value === value ? 'checked' : 'unchecked'}
                    onPress={() => {
                      close();
                      onChange(choice.value);
                    }}
                  />
                ))}
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <Button onPress={close}>{strings.cancel}</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  area: { paddingHorizontal: 0, flexShrink: 1 },
});
