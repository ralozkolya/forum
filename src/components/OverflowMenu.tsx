import { useState } from 'react';
import { IconButton, Menu } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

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
  const [visible, setVisible] = useState(false);
  return (
    <Menu
      visible={visible}
      onDismiss={() => setVisible(false)}
      overlayAccessibilityLabel={strings.close}
      anchorPosition="bottom"
      // Paper adds the status bar height for Android, but edge-to-edge measurements already include it.
      statusBarHeight={0}
      anchor={
        <IconButton
          icon="dots-vertical"
          size={size}
          accessibilityLabel={accessibilityLabel ?? strings.more}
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
