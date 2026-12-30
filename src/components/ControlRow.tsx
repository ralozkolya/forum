import type { ReactNode } from 'react';
import { StyleSheet, View, type AccessibilityProps } from 'react-native';
import { Icon, List, Menu, Switch, Text, useTheme } from 'react-native-paper';

import { LazyMenu, useMenu } from './LazyMenu';

const ICON_SIZE = 24;

interface SwitchRowProps {
  title: string;
  description?: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}

export function SwitchRow({ title, description, value, disabled, onChange }: SwitchRowProps) {
  return (
    <ControlRow
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      title={title}
      description={description}
      onPress={() => onChange(!value)}
    >
      <Switch value={value} disabled={disabled} />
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
  const { colors } = useTheme();
  const menu = useMenu();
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
      onPress={menu.open}
    >
      <LazyMenu
        menu={menu}
        anchor={
          <View style={styles.dropdownValue}>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {current}
            </Text>
            <Icon source="menu-down" size={ICON_SIZE} color={colors.onSurfaceVariant} />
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
              menu.close();
              onSelect(option.value);
            }}
          />
        ))}
      </LazyMenu>
    </ControlRow>
  );
}

interface LinkRowProps {
  title: string;
  description?: string;
  onPress: () => void;
}

/** A row that leads out of the app. */
export function LinkRow(props: LinkRowProps) {
  const { colors } = useTheme();
  return (
    <ControlRow accessibilityRole="button" {...props}>
      <Icon source="open-in-new" size={ICON_SIZE} color={colors.onSurfaceVariant} />
    </ControlRow>
  );
}

interface ControlRowProps extends AccessibilityProps {
  title: string;
  description?: string;
  disabled?: boolean;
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
