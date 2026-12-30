import { Menu } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

import { IconMenu } from './LazyMenu';

export interface MenuAction {
  title: string;
  icon: string;
  onPress: () => void;
}

interface Props {
  actions: MenuAction[];
  accessibilityLabel?: string;
  size?: number;
}

export function OverflowMenu({ actions, accessibilityLabel, size }: Props) {
  const strings = useStrings();
  return (
    <IconMenu
      icon="dots-vertical"
      size={size}
      accessibilityLabel={accessibilityLabel ?? strings.more}
      items={(close) =>
        actions.map(({ title, icon, onPress }) => (
          <Menu.Item
            key={title}
            title={title}
            leadingIcon={icon}
            onPress={() => {
              close();
              onPress();
            }}
          />
        ))
      }
    />
  );
}
