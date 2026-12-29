import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import DrawerLayout, {
  DrawerState,
  type DrawerLayoutMethods,
} from 'react-native-gesture-handler/ReanimatedDrawerLayout';
import { Appbar, Divider, Drawer, Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStrings } from '@/lib/i18n';
import { openInBrowser } from '@/lib/navigation';

const MAX_WIDTH = 320;
const MIN_UNCOVERED_WIDTH = 56;
// Reaches past the strip at the screen edge where Android takes a swipe as its Back gesture.
const EDGE_WIDTH = 60;
// The library's 3 px would turn a slightly moving tap on the list into a swipe.
const MIN_SWIPE_DISTANCE = 15;
const CORNER_RADIUS = 16;
const REPOSITORY_URL = 'https://github.com/ralozkolya/forum';

/** The home screen's header and content, with the navigation drawer over both. */
export function HomeDrawer({ children }: { children: ReactNode }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const drawer = useRef<DrawerLayoutMethods>(null);
  const [open, setOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        drawer.current?.closeDrawer();
        return true;
      });
      return () => subscription.remove();
    }, [open]),
  );

  const openSettings = () => {
    drawer.current?.closeDrawer();
    router.push('/settings');
  };

  const openRepository = () => {
    drawer.current?.closeDrawer();
    void openInBrowser(REPOSITORY_URL);
  };

  return (
    <DrawerLayout
      ref={drawer}
      drawerWidth={Math.min(MAX_WIDTH, windowWidth - MIN_UNCOVERED_WIDTH)}
      edgeWidth={EDGE_WIDTH}
      minSwipeDistance={MIN_SWIPE_DISTANCE}
      overlayColor={colors.backdrop}
      onDrawerStateChanged={(state, willShow) => {
        // While dragging, willShow is always false.
        if (state !== DrawerState.DRAGGING) setOpen(willShow);
      }}
      renderNavigationView={() => (
        <View
          testID="home-drawer"
          style={[
            styles.pane,
            {
              backgroundColor: colors.elevation.level1,
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
            },
          ]}
        >
          <Text variant="titleLarge" accessibilityRole="header" style={styles.title}>
            {strings.appName}
          </Text>
          <ScrollView style={styles.items}>
            <Drawer.Item icon="cog" label={strings.settings.title} onPress={openSettings} />
          </ScrollView>
          <Divider />
          <Drawer.Item
            icon="github"
            label={strings.github}
            right={({ color }) => <Icon source="open-in-new" size={18} color={color} />}
            style={styles.footer}
            onPress={openRepository}
          />
        </View>
      )}
    >
      <Appbar.Header style={{ backgroundColor: colors.elevation.level2 }}>
        <Appbar.Action
          icon="menu"
          accessibilityLabel={strings.openMenu}
          onPress={() => drawer.current?.openDrawer()}
        />
        <Appbar.Content title={strings.appName} />
      </Appbar.Header>
      {children}
    </DrawerLayout>
  );
}

const styles = StyleSheet.create({
  pane: {
    flex: 1,
    borderTopRightRadius: CORNER_RADIUS,
    borderBottomRightRadius: CORNER_RADIUS,
  },
  title: { paddingHorizontal: 28, paddingVertical: 20 },
  items: { flex: 1 },
  footer: { marginVertical: 8 },
});
