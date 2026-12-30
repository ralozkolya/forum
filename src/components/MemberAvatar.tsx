import { Image } from 'expo-image';
import { Avatar, useTheme } from 'react-native-paper';

import { usePicture } from '@/hooks/usePicture';

export function MemberAvatar({ url, size }: { url: string | null; size: number }) {
  return url ? <Picture url={url} size={size} /> : <Placeholder size={size} />;
}

const Placeholder = ({ size }: { size: number }) => <Avatar.Icon icon="account" size={size} />;

function Picture({ url, size }: { url: string; size: number }) {
  const { colors } = useTheme();
  const { source, onError } = usePicture(url);
  if (!source) return <Placeholder size={size} />;
  return (
    <Image
      source={source}
      contentFit="cover"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceVariant,
      }}
      onError={onError}
    />
  );
}
