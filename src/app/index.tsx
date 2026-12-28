import { Stack } from 'expo-router';

import { homeUrl } from '@/api';
import { CategoryList } from '@/components/CategoryList';
import { useHome } from '@/hooks/useHome';
import { strings } from '@/lib/strings';

export default function HomeScreen() {
  const query = useHome();
  return (
    <>
      <Stack.Screen options={{ title: strings.appName }} />
      <CategoryList query={query} categories={query.data?.categories} url={homeUrl()} />
    </>
  );
}
