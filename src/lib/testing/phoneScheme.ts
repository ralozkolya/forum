import { DeviceEventEmitter, type ColorSchemeName } from 'react-native';

type Override = 'light' | 'dark' | 'auto';

let phone: ColorSchemeName = 'light';
let requested: Override = 'auto';
let applied: Override = 'auto';
let announced: ColorSchemeName = 'light';

const effective = (): ColorSchemeName => (applied === 'auto' ? phone : applied);

function emit() {
  announced = effective();
  DeviceEventEmitter.emit('appearanceChanged', { colorScheme: announced });
}

function announce() {
  if (effective() !== announced) emit();
}

/** A fresh process on a phone with this scheme: nothing is overridden. */
export function restartWithPhoneScheme(scheme: ColorSchemeName) {
  phone = scheme;
  requested = 'auto';
  applied = 'auto';
  emit();
}

/** Android applies a requested scheme later, on its UI thread. Tests say when. */
export function applyRequestedScheme() {
  applied = requested;
  announce();
}

export function setPhoneScheme(scheme: ColorSchemeName) {
  phone = scheme;
  announce();
}

// Stands in for the native module behind Appearance.
export const mockNativeAppearance = {
  getColorScheme: effective,
  setColorScheme: (scheme: Override) => {
    requested = scheme;
  },
  addListener: () => {},
  removeListeners: () => {},
};
