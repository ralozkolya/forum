import { IconButton, Tooltip } from 'react-native-paper';

interface Props {
  label: string;
  icon: string;
  color?: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}

export function HeaderAction({ label, icon, color, disabled, loading, onPress }: Props) {
  return (
    <Tooltip title={label}>
      <IconButton
        icon={icon}
        iconColor={color}
        accessibilityLabel={label}
        disabled={disabled}
        loading={loading}
        onPress={onPress}
      />
    </Tooltip>
  );
}
