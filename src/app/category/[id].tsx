import { Stack, useLocalSearchParams } from 'expo-router';

import { categoryUrl } from '@/api';
import { CategoryList } from '@/components/CategoryList';
import { useCategory } from '@/hooks/useCategory';
import { useStrings } from '@/lib/i18n';

export default function CategoryScreen() {
  const strings = useStrings();
  const params = useLocalSearchParams<{ id: string }>();
  const id = Number(params.id);
  const query = useCategory(id);
  return (
    <>
      <Stack.Screen options={{ title: query.data?.name ?? strings.category.title }} />
      <CategoryList
        query={query}
        categories={query.data && [query.data]}
        url={categoryUrl(id)}
        showSectionHeaders={false}
      />
    </>
  );
}
