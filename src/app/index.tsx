import { homeUrl } from '@/api';
import { CategoryList } from '@/components/CategoryList';
import { HomeDrawer } from '@/components/HomeDrawer';
import { useHome } from '@/hooks/useHome';

export default function HomeScreen() {
  const query = useHome();
  return (
    <HomeDrawer>
      <CategoryList query={query} categories={query.data?.categories} url={homeUrl()} />
    </HomeDrawer>
  );
}
