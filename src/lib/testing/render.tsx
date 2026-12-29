import { QueryClient, QueryClientProvider, type DefaultOptions } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MD3LightTheme, PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ImageViewerHost } from '@/components/ImageViewerHost';
import { SnackbarHost } from '@/components/SnackbarHost';

const metrics = {
  frame: { x: 0, y: 0, width: 400, height: 800 },
  insets: { top: 24, bottom: 16, left: 0, right: 0 },
};
const theme = { ...MD3LightTheme, animation: { scale: 0 } };

export function renderWithProviders(ui: ReactElement, queries: DefaultOptions['queries'] = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, ...queries, gcTime: Infinity } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={metrics}>
        <QueryClientProvider client={client}>
          <PaperProvider theme={theme}>
            {children}
            <SnackbarHost />
            <ImageViewerHost />
          </PaperProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
  return render(ui, { wrapper });
}
