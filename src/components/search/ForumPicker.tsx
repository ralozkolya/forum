import { useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions } from 'react-native';
import { Button, Checkbox, Dialog, List, Portal } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';
import type { SearchForum } from '@/models/types';

const MAX_WINDOW_SHARE = 0.6;
const INDENT = 16;

interface Props {
  forums: SearchForum[];
  /** None means all forums. */
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function ForumPicker({ forums, selected, onChange }: Props) {
  const strings = useStrings();
  const [open, setOpen] = useState(false);
  const names = forums.filter(({ value }) => selected.includes(value)).map(({ name }) => name);
  return (
    <>
      <List.Item
        title={strings.search.forums}
        description={names.length > 0 ? names.join(', ') : strings.search.allForums}
        descriptionNumberOfLines={3}
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        right={(props) => <List.Icon {...props} icon="menu-down" />}
      />
      {open ? (
        <ForumDialog
          forums={forums}
          selected={selected}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function ForumDialog({ forums, selected, onChange, onClose }: Props & { onClose: () => void }) {
  const strings = useStrings();
  const { height } = useWindowDimensions();
  const toggle = (value: string) =>
    onChange(
      selected.includes(value) ? selected.filter((other) => other !== value) : [...selected, value],
    );
  return (
    <Portal>
      <Dialog visible onDismiss={onClose}>
        <Dialog.Title>{strings.search.forums}</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          <FlatList
            testID="search-forums"
            style={{ maxHeight: height * MAX_WINDOW_SHARE }}
            data={forums}
            extraData={selected}
            keyExtractor={({ value }) => value}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <Checkbox.Item
                label={strings.search.allForums}
                status={selected.length === 0 ? 'checked' : 'unchecked'}
                onPress={() => onChange([])}
              />
            }
            renderItem={({ item: { value, name, depth } }) => (
              <Checkbox.Item
                label={name}
                labelVariant={depth === 0 ? 'titleSmall' : 'bodyLarge'}
                status={selected.includes(value) ? 'checked' : 'unchecked'}
                style={{ paddingLeft: INDENT * (depth + 1) }}
                onPress={() => toggle(value)}
              />
            )}
          />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onClose}>{strings.search.done}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  area: { paddingHorizontal: 0 },
});
