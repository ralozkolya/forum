/** Jest has Node's FormData, which refuses what the device's accepts for a file. */
export function installDeviceFormData() {
  const { default: ReactNative } = jest.requireActual('react-native/Libraries/Network/FormData');
  jest.requireActual('expo/src/winter/FormData').installFormDataPatch(ReactNative);
  globalThis.FormData = ReactNative;
}

/** Encodes a form with Expo's own code, as the fetch on the device does. */
export const encodeFormData = (form: FormData): Promise<{ body: Uint8Array; boundary: string }> =>
  jest.requireActual('expo/src/winter/fetch/convertFormData').convertFormDataAsync(form);
