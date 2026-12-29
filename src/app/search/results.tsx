import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList } from 'react-native';
import { Divider, ProgressBar } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pager } from '@/components/Pager';
import { SearchMessage } from '@/components/search/SearchMessage';
import { SearchPostRow } from '@/components/search/SearchPostRow';
import { ErrorState, LoadingState } from '@/components/states';
import { TopicRow } from '@/components/TopicRow';
import { useSearchPage, type ResultsPosition } from '@/hooks/useSearch';
import { useStrings } from '@/lib/i18n';
import type { SearchPage, SearchResult } from '@/models/types';

const keyExtractor = (result: SearchResult) =>
  result.type === 'topic' ? `topic-${result.topic.id}` : `post-${result.post.id}`;
const renderItem = ({ item }: { item: SearchResult }) =>
  item.type === 'topic' ? (
    <TopicRow topic={item.topic} forumName={item.forum?.name} />
  ) : (
    <SearchPostRow post={item.post} />
  );

export default function SearchResultsScreen() {
  const strings = useStrings();
  const { url = '', query: words } = useLocalSearchParams<{ url: string; query?: string }>();
  const [position, setPosition] = useState<ResultsPosition>({ address: url, offset: 0 });
  const { data, error, isFetching, isPlaceholderData, refetch } = useSearchPage(url, position);
  const retry = () => void refetch();
  return (
    <>
      <Stack.Screen options={{ title: words || strings.search.title }} />
      {isPlaceholderData || (data && isFetching) ? <ProgressBar indeterminate /> : null}
      {data?.kind === 'page' ? (
        <Results
          page={data.page}
          requestedOffset={isPlaceholderData ? position.offset : null}
          onPage={(offset) => setPosition({ address: data.page.pagesUrl ?? url, offset })}
        />
      ) : data ? (
        <SearchMessage notice={data} onRetry={isFetching ? undefined : retry} />
      ) : error && !isFetching ? (
        <ErrorState error={error} onRetry={retry} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

interface ResultsProps {
  page: SearchPage;
  /** Of the page that is on its way while this one is still shown. */
  requestedOffset: number | null;
  onPage: (offset: number) => void;
}

function Results({ page: { results, pagination }, requestedOffset, onPage }: ResultsProps) {
  const insets = useSafeAreaInsets();
  const { currentPage, offset, perPage, totalPages } = pagination;
  const hasPager = totalPages > 1;
  return (
    <>
      <FlatList
        // Remounting puts the new page at its top without scrolling through the old one.
        key={offset}
        testID="search-results"
        style={{ flex: 1 }}
        data={results}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ItemSeparatorComponent={Divider}
        contentContainerStyle={{ paddingBottom: hasPager ? 0 : insets.bottom }}
      />
      {hasPager ? (
        <Pager
          page={requestedOffset === null ? currentPage : Math.floor(requestedOffset / perPage) + 1}
          totalPages={totalPages}
          onChange={(target) => onPage((target - 1) * perPage)}
        />
      ) : null}
    </>
  );
}
