import { useEffect, useState } from 'react';

/**
 * False for a screen's first two frames. Android offers autofill only for fields laid out after
 * their screen is on the window, and what is mounted together with the screen never is:
 * https://github.com/software-mansion/react-native-screens/issues/5251
 */
export function useLaidOutOnWindow(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setReady(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return ready;
}
