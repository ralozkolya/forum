import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';

import { AppHeader } from '@/components/AppHeader';
import { ImageViewerHost } from '@/components/ImageViewerHost';
import { SnackbarHost } from '@/components/SnackbarHost';
import { queryClient } from '@/lib/queryClient';

export default function RootLayout() {
  const isDark = useColorScheme() === 'dark';
  const paperTheme = isDark ? MD3DarkTheme : MD3LightTheme;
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

  return (
    <QueryClientProvider client={queryClient}>
      <PaperProvider theme={paperTheme}>
        <ThemeProvider value={navigationTheme}>
          <Stack screenOptions={{ header: (props) => <AppHeader {...props} /> }}>
            <Stack.Screen name="verify" options={{ presentation: 'modal', headerShown: false }} />
          </Stack>
          <SnackbarHost />
          <ImageViewerHost />
          <StatusBar style="auto" />
        </ThemeProvider>
      </PaperProvider>
    </QueryClientProvider>
  );
}
