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

type LeaveHandler = (event: { repeat: () => void }) => void;

let onLeave: LeaveHandler | null = null;

function usePreventRemove(prevent: boolean, handler: LeaveHandler) {
  useEffect(() => {
    onLeave = prevent ? handler : null;
    return () => {
      onLeave = null;
    };
  }, [prevent, handler]);
  return () => {
    onLeave = null;
  };
}

/** The back button. Goes back unless the screen holds it up. */
export function pressBack() {
  const { back } = mockRouter.router;
  if (onLeave) onLeave({ repeat: back });
  else back();
}

interface ScreenProps {
  options: { title?: string; headerRight?: () => ReactNode };
}

const navigation = { setParams: (next: Params) => setRouteParams({ ...params, ...next }) };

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
  useNavigation: () => navigation,
  useFocusEffect,
  usePreventRemove,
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
