import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';

import { homeUrl } from '@/api';
import { CategoryList } from '@/components/CategoryList';
import { HomeDrawer } from '@/components/HomeDrawer';
import { useHome } from '@/hooks/useHome';
import { openInBrowser } from '@/lib/navigation';

export default function HomeScreen() {
  const query = useHome();
  const navigation = useNavigation<{ setParams: (params: { link?: string }) => void }>();
  const { link } = useLocalSearchParams<{ link?: string }>();
  useEffect(() => {
    if (!link) return;
    // Unlike `router`, it already works while the app is starting.
    navigation.setParams({ link: undefined });
    void openInBrowser(link);
  }, [link, navigation]);
  return (
    <HomeDrawer>
      <CategoryList query={query} categories={query.data?.categories} url={homeUrl()} />
    </HomeDrawer>
  );
}
