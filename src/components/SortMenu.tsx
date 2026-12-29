import { useState } from 'react';
import { Divider, IconButton, Menu } from 'react-native-paper';

import type { TopicSort } from '@/hooks/useForumTopics';
import { useStrings } from '@/lib/i18n';
import type { SortDirection, TopicSortKey } from '@/models/types';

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
  const [visible, setVisible] = useState(false);

  const directions: { value: SortDirection; title: string }[] = [
    { value: 'asc', title: strings.forum.ascending },
    { value: 'desc', title: strings.forum.descending },
  ];

  const select = (next: TopicSort) => {
    setVisible(false);
    onChange(next);
  };

  return (
    <Menu
      visible={visible}
      onDismiss={() => setVisible(false)}
      overlayAccessibilityLabel={strings.close}
      anchorPosition="bottom"
      // Paper adds the status bar height for Android, but edge-to-edge measurements already include it.
      statusBarHeight={0}
      anchor={
        <IconButton
          icon="sort"
          accessibilityLabel={strings.forum.sort}
          onPress={() => setVisible(true)}
        />
      }
    >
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
    </Menu>
  );
}
