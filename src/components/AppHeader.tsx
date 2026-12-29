import type { NativeStackHeaderProps } from 'expo-router';
import { Appbar, useTheme } from 'react-native-paper';

import { useStrings } from '@/lib/i18n';

// A JS header rather than the native one: Paper menus have to measure their anchor, which is
// unreliable for views hosted inside a native toolbar.
export function AppHeader({ back, options, navigation }: NativeStackHeaderProps) {
  const strings = useStrings();
  const { colors } = useTheme();
  return (
    <Appbar.Header style={{ backgroundColor: colors.elevation.level2 }}>
      {back ? (
        <Appbar.BackAction accessibilityLabel={strings.back} onPress={navigation.goBack} />
      ) : null}
      <Appbar.Content title={options.title ?? ''} />
      {options.headerRight?.({ canGoBack: Boolean(back) })}
    </Appbar.Header>
  );
}
