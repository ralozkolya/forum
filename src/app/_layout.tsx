import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { configureFonts, MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';

import { AppHeader } from '@/components/AppHeader';
import { ImageViewerHost } from '@/components/ImageViewerHost';
import { SnackbarHost } from '@/components/SnackbarHost';
import { SubscriptionsPreload } from '@/components/SubscriptionsPreload';
import { useSessionEndedNotice } from '@/hooks/useSessionEndedNotice';
import { useSettingsReady } from '@/hooks/useSettingsReady';
import { useThemeSetting } from '@/hooks/useThemeSetting';
import { queryClient } from '@/lib/queryClient';

// A link from another app opens its screen on top of the home screen, so that Back leads there.
export const unstable_settings = { anchor: 'index' };

void SplashScreen.preventAutoHideAsync().catch(() => {});

// Georgian letters are drawn in a taller font than Roboto. Material's 16 for text of size 12 is
// less than that font needs, and Android then cuts the lowest pixels of a letter like ტ.
const SMALL_TEXT = { lineHeight: 18 };
const FONTS = configureFonts({ config: { bodySmall: SMALL_TEXT, labelMedium: SMALL_TEXT } });

export default function RootLayout() {
  const isDark = useColorScheme() === 'dark';
  const paperTheme = { ...(isDark ? MD3DarkTheme : MD3LightTheme), fonts: FONTS };
  const navigationBase = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...navigationBase,
    colors: {
      ...navigationBase.colors,
      primary: paperTheme.colors.primary,
      background: paperTheme.colors.background,
      card: paperTheme.colors.elevation.level2,
      text: paperTheme.colors.onSurface,
      border: paperTheme.colors.outlineVariant,
      notification: paperTheme.colors.error,
    },
  };

  const { background } = paperTheme.colors;
  useEffect(() => {
    // The window keeps the background of the theme it was created in.
    void SystemUI.setBackgroundColorAsync(background).catch(() => {});
  }, [background]);

  useSessionEndedNotice();
  useThemeSetting();
  const ready = useSettingsReady();
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  return (
    <GestureHandlerRootView>
      <QueryClientProvider client={queryClient}>
        <SubscriptionsPreload />
        <PaperProvider theme={paperTheme}>
          <ThemeProvider value={navigationTheme}>
            <Stack screenOptions={{ header: (props) => <AppHeader {...props} /> }}>
              <Stack.Screen name="index" options={{ headerShown: false }} />
              <Stack.Screen name="verify" options={{ presentation: 'modal', headerShown: false }} />
            </Stack>
            <SnackbarHost />
            <ImageViewerHost />
            {ready ? null : (
              // Hides the default language where the splash screen cannot be kept up. The navigator
              // still has to render underneath.
              <View
                testID="startup-cover"
                style={[StyleSheet.absoluteFill, { backgroundColor: paperTheme.colors.background }]}
              />
            )}
            <StatusBar style="auto" />
          </ThemeProvider>
        </PaperProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
