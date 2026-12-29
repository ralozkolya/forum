import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Text } from 'react-native';

type Params = Record<string, string | undefined>;

let params: Params = {};
const listeners = new Set<() => void>();

export function setRouteParams(next: Params) {
  params = next;
  listeners.forEach((listener) => listener());
}

let focused = true;

export function setScreenFocused(next: boolean) {
  focused = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function useFocusEffect(effect: () => void | (() => void)) {
  const isFocused = useSyncExternalStore(subscribe, () => focused);
  useEffect(() => (isFocused ? effect() : undefined), [effect, isFocused]);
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
  useFocusEffect,
  useLocalSearchParams: () => useSyncExternalStore(subscribe, () => params),
  Stack: {
    Screen: ({ options }: ScreenProps) => (
      <>
        <Text testID="header-title">{options.title}</Text>
        {options.headerRight?.()}
      </>
    ),
  },
};
