import { useState, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, Menu } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

interface MenuState {
  visible: boolean;
  openings: number;
  open: () => void;
  close: () => void;
}

export function useMenu(): MenuState {
  const [visible, setVisible] = useState(false);
  const [openings, setOpenings] = useState(0);
  return {
    visible,
    openings,
    open: () => {
      if (visible) return;
      setOpenings(openings + 1);
      setVisible(true);
    },
    close: () => setVisible(false),
  };
}

interface LazyMenuProps {
  menu: MenuState;
  anchor: ReactElement;
  children: ReactNode;
}

// A Paper menu that mounts closed plays its closing animation and then updates its state, and one
// opened while it closes never shows. So there is none before the first opening, and a new one for
// each. The anchor mounts again with it, so what opens the menu must not be in the anchor.
export function LazyMenu({ menu, anchor, children }: LazyMenuProps) {
  const strings = useStrings();
  if (menu.openings === 0) return anchor;
  return (
    <Menu
      key={menu.openings}
      visible={menu.visible}
      onDismiss={menu.close}
      overlayAccessibilityLabel={strings.close}
      anchorPosition="bottom"
      // Paper adds the status bar height for Android, but edge-to-edge measurements already
      // include it.
      statusBarHeight={0}
      anchor={anchor}
    >
      {children}
    </Menu>
  );
}

interface IconMenuProps {
  icon: string;
  size?: number;
  accessibilityLabel: string;
  items: (close: () => void) => ReactNode;
}

export function IconMenu({ icon, size, accessibilityLabel, items }: IconMenuProps) {
  const menu = useMenu();
  return (
    <View>
      <IconButton
        icon={icon}
        size={size}
        accessibilityLabel={accessibilityLabel}
        onPress={menu.open}
      />
      {menu.openings > 0 ? (
        // The menu measures an empty square over the button, which keeps its ripple and focus.
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LazyMenu menu={menu} anchor={<View style={styles.square} />}>
            {items(menu.close)}
          </LazyMenu>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  square: { aspectRatio: 1 },
});
