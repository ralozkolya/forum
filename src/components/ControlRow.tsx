import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type AccessibilityProps } from 'react-native';
import { Icon, List, Menu, Switch, Text, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

const DROPDOWN_ICON_SIZE = 24;

interface SwitchRowProps {
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

export function SwitchRow({ title, description, value, onChange }: SwitchRowProps) {
  return (
    <ControlRow
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      title={title}
      description={description}
      onPress={() => onChange(!value)}
    >
      <Switch value={value} />
    </ControlRow>
  );
}

interface DropdownRowProps<T extends string> {
  title: string;
  description?: string;
  value: T;
  options: { value: T; label: string }[];
  onSelect: (value: T) => void;
}

export function DropdownRow<T extends string>({
  title,
  description,
  value,
  options,
  onSelect,
}: DropdownRowProps<T>) {
  const strings = useStrings();
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  const current = options.find((option) => option.value === value)?.label;
  return (
    <ControlRow
      accessibilityRole="combobox"
      // Android reads the label and value instead of the texts in the row, description included.
      accessibilityLabel={title}
      accessibilityValue={{ text: current }}
      accessibilityHint={description}
      title={title}
      description={description}
      // Paper drops a menu opened during its closing animation and leaves it "visible" but not shown.
      // Toggling lets the row recover.
      onPress={() => setVisible((shown) => !shown)}
    >
      <Menu
        visible={visible}
        onDismiss={() => setVisible(false)}
        overlayAccessibilityLabel={strings.close}
        anchorPosition="bottom"
        // As in OverflowMenu: edge-to-edge measurements already include the status bar.
        statusBarHeight={0}
        anchor={
          <View style={styles.dropdownValue}>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {current}
            </Text>
            <Icon source="menu-down" size={DROPDOWN_ICON_SIZE} color={colors.onSurfaceVariant} />
          </View>
        }
      >
        {options.map((option) => (
          <Menu.Item
            key={option.value}
            title={option.label}
            trailingIcon={option.value === value ? 'check' : undefined}
            accessibilityState={{ selected: option.value === value }}
            containerStyle={styles.dropdownOption}
            onPress={() => {
              setVisible(false);
              onSelect(option.value);
            }}
          />
        ))}
      </Menu>
    </ControlRow>
  );
}

interface ControlRowProps extends AccessibilityProps {
  title: string;
  description?: string;
  onPress: () => void;
  children: ReactNode;
}

function ControlRow({ children, ...item }: ControlRowProps) {
  return (
    <List.Item
      {...item}
      titleNumberOfLines={0}
      descriptionNumberOfLines={0}
      right={() => (
        // The row is the control; what is on its right only shows its state.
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
  // Makes a row without a description as tall as one with it.
  dropdownValue: { minHeight: 36, flexDirection: 'row', alignItems: 'center' },
  dropdownOption: { justifyContent: 'space-between' },
});
