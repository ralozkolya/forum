import { Divider, Menu } from 'react-native-paper';

import type { TopicSort } from '@/hooks/useForumTopics';
import { useStrings } from '@/lib/i18n';
import type { SortDirection, TopicSortKey } from '@/models/types';

import { IconMenu } from './LazyMenu';

const DEFAULT_DIRECTION: Record<TopicSortKey, SortDirection> = {
  last_post: 'desc',
  title: 'asc',
  starter_name: 'asc',
  posts: 'desc',
  views: 'desc',
  start_date: 'desc',
  last_poster_name: 'asc',
};
const SORT_KEYS = Object.keys(DEFAULT_DIRECTION) as TopicSortKey[];

interface Props {
  sort: TopicSort;
  onChange: (sort: TopicSort) => void;
}

export function SortMenu({ sort, onChange }: Props) {
  const strings = useStrings();

  const directions: { value: SortDirection; title: string }[] = [
    { value: 'asc', title: strings.forum.ascending },
    { value: 'desc', title: strings.forum.descending },
  ];

  return (
    <IconMenu
      icon="sort"
      accessibilityLabel={strings.forum.sort}
      items={(close) => {
        const select = (next: TopicSort) => {
          close();
          onChange(next);
        };
        return (
          <>
            {SORT_KEYS.map((key) => (
              <Menu.Item
                key={key}
                dense
                title={strings.forum.sortKeys[key]}
                trailingIcon={sort.key === key ? 'check' : undefined}
                onPress={() =>
                  select(key === sort.key ? sort : { key, direction: DEFAULT_DIRECTION[key] })
                }
              />
            ))}
            <Divider />
            {directions.map(({ value, title }) => (
              <Menu.Item
                key={value}
                dense
                title={title}
                leadingIcon={value === 'asc' ? 'sort-ascending' : 'sort-descending'}
                trailingIcon={sort.direction === value ? 'check' : undefined}
                onPress={() => select({ ...sort, direction: value })}
              />
            ))}
          </>
        );
      }}
    />
  );
}
