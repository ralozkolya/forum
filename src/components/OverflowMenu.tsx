import type { ReactNode } from 'react';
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
  /** Items below the actions, which mount each time the menu opens. */
  moreItems?: (close: () => void) => ReactNode;
  accessibilityLabel?: string;
  size?: number;
}

export function OverflowMenu({ actions, moreItems, accessibilityLabel, size }: Props) {
  const strings = useStrings();
  return (
    <IconMenu
      icon="dots-vertical"
      size={size}
      accessibilityLabel={accessibilityLabel ?? strings.more}
      items={(close) => (
        <>
          {actions.map(({ title, icon, onPress }) => (
            <Menu.Item
              key={title}
              title={title}
              leadingIcon={icon}
              onPress={() => {
                close();
                onPress();
              }}
            />
          ))}
          {moreItems?.(close)}
        </>
      )}
    />
  );
}
