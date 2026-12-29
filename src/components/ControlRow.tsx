import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { List, RadioButton, Switch } from 'react-native-paper';

interface SwitchRowProps {
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

export function SwitchRow({ title, description, value, onChange }: SwitchRowProps) {
  return (
    <ControlRow
      role="switch"
      title={title}
      description={description}
      checked={value}
      onPress={() => onChange(!value)}
    >
      <Switch value={value} />
    </ControlRow>
  );
}

interface RadioRowProps {
  title: string;
  description: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
}

// RadioButton.Item has no description.
export function RadioRow({ title, description, value, checked, onSelect }: RadioRowProps) {
  return (
    <ControlRow
      role="radio"
      title={title}
      description={description}
      checked={checked}
      onPress={onSelect}
    >
      <RadioButton value={value} status={checked ? 'checked' : 'unchecked'} />
    </ControlRow>
  );
}

interface ControlRowProps {
  role: 'switch' | 'radio';
  title: string;
  description?: string;
  checked: boolean;
  onPress: () => void;
  children: ReactNode;
}

function ControlRow({ role, title, description, checked, onPress, children }: ControlRowProps) {
  return (
    <List.Item
      title={title}
      titleNumberOfLines={0}
      description={description}
      descriptionNumberOfLines={0}
      accessibilityRole={role}
      accessibilityState={{ checked }}
      onPress={onPress}
      right={() => (
        // The row is the control; the switch or radio button only shows its state.
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={styles.control}
        >
          {children}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  control: { marginLeft: 16, justifyContent: 'center' },
});
