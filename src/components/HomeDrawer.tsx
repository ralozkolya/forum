import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import DrawerLayout, {
  DrawerState,
  type DrawerLayoutMethods,
} from 'react-native-gesture-handler/ReanimatedDrawerLayout';
import { Appbar, Badge, Divider, Drawer, Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { memberSession } from '@/api/memberSession';
import { signOutAndReload } from '@/lib/auth';
import { useStrings } from '@/lib/i18n';
import {
  openIgnoredMembers,
  openInBrowser,
  openMessages,
  openProfile,
  openSearch,
} from '@/lib/navigation';
import { useStore } from '@/lib/store';

import { DrawerSubscriptions } from './DrawerSubscriptions';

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
  const queryClient = useQueryClient();
  const member = useStore(memberSession.store);
  const newMessages = useStore(memberSession.newMessages);
  const [signingOut, setSigningOut] = useState(false);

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

  const openMessageList = () => {
    drawer.current?.closeDrawer();
    openMessages();
  };

  const ownId = member?.id ?? null;
  const openOwnProfile = () => {
    drawer.current?.closeDrawer();
    if (ownId !== null) openProfile(ownId, member?.name);
  };

  const openIgnored = () => {
    drawer.current?.closeDrawer();
    openIgnoredMembers();
  };

  const openSignIn = () => {
    drawer.current?.closeDrawer();
    router.push('/sign-in');
  };

  const signOut = () => {
    drawer.current?.closeDrawer();
    setSigningOut(true);
    void signOutAndReload(queryClient).finally(() => setSigningOut(false));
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
          <View style={styles.header}>
            <Text variant="titleLarge" accessibilityRole="header">
              {strings.appName}
            </Text>
            {member ? (
              <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
                {strings.auth.signedInAs(member.name)}
              </Text>
            ) : null}
          </View>
          <ScrollView style={styles.items}>
            {member ? (
              <>
                {ownId === null ? null : (
                  <Drawer.Item
                    icon="account"
                    label={strings.profile.title}
                    onPress={openOwnProfile}
                  />
                )}
                <Drawer.Item
                  icon="email"
                  label={strings.messages.title}
                  accessibilityLabel={
                    newMessages > 0
                      ? `${strings.messages.title}, ${strings.messages.unreadCount(newMessages)}`
                      : strings.messages.title
                  }
                  right={() =>
                    newMessages > 0 ? <Badge style={styles.badge}>{newMessages}</Badge> : null
                  }
                  onPress={openMessageList}
                />
                <Drawer.Item
                  icon="account-cancel"
                  label={strings.moderation.ignoredMembers}
                  onPress={openIgnored}
                />
                <Drawer.Item
                  icon="logout"
                  label={strings.auth.signOut}
                  disabled={signingOut}
                  onPress={signOut}
                />
                <DrawerSubscriptions
                  open={open}
                  onLeave={() => drawer.current?.closeDrawer()}
                />
              </>
            ) : (
              <Drawer.Item icon="login" label={strings.auth.signIn} onPress={openSignIn} />
            )}
          </ScrollView>
          <Divider />
          <View style={styles.footer}>
            <Drawer.Item icon="cog" label={strings.settings.title} onPress={openSettings} />
            <Drawer.Item
              icon="github"
              label={strings.github}
              right={({ color }) => <Icon source="open-in-new" size={18} color={color} />}
              onPress={openRepository}
            />
          </View>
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
        <Appbar.Action
          icon="magnify"
          accessibilityLabel={strings.search.title}
          onPress={() => openSearch()}
        />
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
  header: { paddingHorizontal: 28, paddingVertical: 20 },
  items: { flex: 1 },
  footer: { paddingVertical: 8 },
  badge: { alignSelf: 'center' },
});
