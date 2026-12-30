import { Menu } from 'react-native-paper';

import { useSubscriptions, type SubscriptionChange } from '@/hooks/useSubscriptions';
import { useStrings } from '@/lib/i18n';
import type { SubscriptionKind } from '@/lib/subscriptions';
import type { SubscriptionList } from '@/models/types';

interface Props {
  kind: SubscriptionKind;
  /** Of the topic or the section. */
  id: number;
  trackUrl: string;
  /** Whether a change is under way. */
  changing: boolean;
  onChange: (change: SubscriptionChange) => void;
}

function endOf(
  list: SubscriptionList | undefined,
  kind: SubscriptionKind,
  id: number,
): SubscriptionChange | null {
  if (!list) return null;
  if (kind === 'topics') {
    const item = list.topics.find((topic) => topic.id === id);
    return item ? { kind: 'unsubscribe', to: kind, item, form: list.form } : null;
  }
  const item = list.sections.find((section) => section.id === id);
  return item ? { kind: 'unsubscribe', to: kind, item } : null;
}

export function SubscriptionMenuItem({ kind, id, trackUrl, changing, onChange }: Props) {
  const strings = useStrings();
  const { data, isFetching } = useSubscriptions();
  const end = endOf(data, kind, id);
  return (
    <Menu.Item
      title={end ? strings.subscriptions.unsubscribe : strings.subscriptions.subscribe}
      leadingIcon={end ? 'bell-off' : 'bell-plus'}
      disabled={changing || (!data && isFetching)}
      onPress={() => onChange(end ?? { kind: 'subscribe', to: kind, trackUrl })}
    />
  );
}
