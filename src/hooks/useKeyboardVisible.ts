import { useSyncExternalStore } from 'react';
import { Keyboard } from 'react-native';

function subscribe(listener: () => void) {
  const subscriptions = (['keyboardDidShow', 'keyboardDidHide'] as const).map((event) =>
    Keyboard.addListener(event, listener),
  );
  return () => subscriptions.forEach((subscription) => subscription.remove());
}

export const useKeyboardVisible = () => useSyncExternalStore(subscribe, () => Keyboard.isVisible());
