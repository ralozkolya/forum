import { useState } from 'react';
import { IconButton, Menu } from 'react-native-paper';

import { strings } from '@/lib/strings';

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

export function OverflowMenu({ actions, accessibilityLabel = strings.more, size }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <Menu
      visible={visible}
      onDismiss={() => setVisible(false)}
      anchorPosition="bottom"
      // Paper adds the status bar height for Android, but edge-to-edge measurements already include it.
      statusBarHeight={0}
      anchor={
        <IconButton
          icon="dots-vertical"
          size={size}
          accessibilityLabel={accessibilityLabel}
          onPress={() => setVisible(true)}
        />
      }
    >
      {actions.map(({ title, icon, onPress }) => (
        <Menu.Item
          key={title}
          title={title}
          leadingIcon={icon}
          onPress={() => {
            setVisible(false);
            onPress();
          }}
        />
      ))}
    </Menu>
  );
}
