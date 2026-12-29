import { Image } from 'expo-image';
import { useState } from 'react';
import { Avatar, useTheme } from 'react-native-paper';

export function MemberAvatar({ url, size }: { url: string | null; size: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <Avatar.Icon icon="account" size={size} />;
  return (
    <Image
      source={{ uri: url }}
      contentFit="cover"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceVariant,
      }}
      onError={() => setFailed(true)}
    />
  );
}
