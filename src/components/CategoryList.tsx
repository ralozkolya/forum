import type { UseQueryResult } from '@tanstack/react-query';
import { RefreshControl, SectionList } from 'react-native';
import { Divider } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useManualRefresh } from '@/hooks/useManualRefresh';
import { useStrings } from '@/lib/i18n';
import type { Category, ForumSummary } from '@/models/types';

import { ForumRow } from './ForumRow';
import { SectionHeader } from './SectionHeader';
import { EmptyState, ErrorState, InlineError, LoadingState } from './states';

const keyExtractor = (forum: ForumSummary) => String(forum.id);
const renderItem = ({ item }: { item: ForumSummary }) => <ForumRow forum={item} />;

interface Props {
  query: Pick<UseQueryResult<unknown>, 'error' | 'refetch'>;
  categories: Category[] | undefined;
  url: string;
  showSectionHeaders?: boolean;
}

export function CategoryList({ query, categories, url, showSectionHeaders = true }: Props) {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);

  if (!categories) {
    return query.error ? (
      <ErrorState error={query.error} url={url} onRetry={() => void query.refetch()} />
    ) : (
      <LoadingState />
    );
  }

  return (
    <SectionList
      testID="category-list"
      sections={categories
        .filter(({ forums }) => forums.length > 0)
        .map(({ id, name, forums }) => ({ key: String(id), title: name, data: forums }))}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      renderSectionHeader={({ section }) =>
        showSectionHeaders ? <SectionHeader title={section.title} /> : null
      }
      ItemSeparatorComponent={Divider}
      ListHeaderComponent={
        query.error ? (
          <InlineError message={strings.refreshFailed} error={query.error} onRetry={onRefresh} />
        ) : undefined
      }
      ListEmptyComponent={<EmptyState message={strings.home.empty} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom }}
    />
  );
}
