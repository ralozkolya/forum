import { useSyncExternalStore, type ReactNode } from 'react';
import { Text } from 'react-native';

type Params = Record<string, string | undefined>;

let params: Params = {};
const listeners = new Set<() => void>();

export function setRouteParams(next: Params) {
  params = next;
  listeners.forEach((listener) => listener());
}

interface ScreenProps {
  options: { title?: string; headerRight?: () => ReactNode };
}

// Stands in for expo-router: records navigation and renders the header inline.
export const mockRouter = {
  router: {
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    setParams: jest.fn((next: Params) => setRouteParams({ ...params, ...next })),
  },
  useLocalSearchParams: () =>
    useSyncExternalStore(
      (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      () => params,
    ),
  Stack: {
    Screen: ({ options }: ScreenProps) => (
      <>
        <Text testID="header-title">{options.title}</Text>
        {options.headerRight?.()}
      </>
    ),
  },
};
