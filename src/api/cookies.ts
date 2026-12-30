import { Networking } from 'react-native';

const TIMEOUT_MS = 2_000;

/** Deletes every cookie of the app, those of its WebViews included. False when that is not certain. */
export function clearCookies(): Promise<boolean> {
  return new Promise((resolve) => {
    // Without a WebView on the device the callback never comes.
    const timer = setTimeout(() => resolve(false), TIMEOUT_MS);
    const finish = (cleared: boolean) => {
      clearTimeout(timer);
      resolve(cleared);
    };
    try {
      // The callback's value only tells whether there were any cookies.
      Networking.clearCookies(() => finish(true));
    } catch {
      finish(false);
    }
  });
}
