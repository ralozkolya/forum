import { List, useTheme } from 'react-native-paper';

export function SectionHeader({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <List.Subheader
      numberOfLines={2}
      style={{ backgroundColor: colors.elevation.level1, color: colors.primary }}
    >
      {title}
    </List.Subheader>
  );
}
