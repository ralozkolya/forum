import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  ActivityIndicator,
  Drawer,
  Icon,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';

import { useOpenTopic } from '@/hooks/useOpenTopic';
import { useSubscriptions } from '@/hooks/useSubscriptions';
import { useStrings } from '@/lib/i18n';
import { openForum } from '@/lib/navigation';
import type { SubscribedSection, SubscribedTopic } from '@/models/types';

import { FirstUnreadButton } from './FirstUnreadButton';
import { InlineError } from './states';

interface Props {
  /** Whether the drawer is open. Opening it is what replaces an old list. */
  open: boolean;
  onLeave: () => void;
}

export function DrawerSubscriptions({ open, onLeave }: Props) {
  const strings = useStrings();
  const { colors } = useTheme();
  const { data, error, isFetching, refetch } = useSubscriptions(open);
  return (
    <Drawer.Section title={strings.subscriptions.title} showDivider={false}>
      {error && !isFetching ? (
        <InlineError
          message={strings.subscriptions.loadFailed}
          error={error}
          onRetry={() => void refetch()}
        />
      ) : null}
      {data ? (
        <>
          {data.sections.map((section) => (
            <SectionRow key={section.id} section={section} onLeave={onLeave} />
          ))}
          {data.topics.map((topic) => (
            <TopicRow key={topic.subscriptionId} topic={topic} onLeave={onLeave} />
          ))}
        </>
      ) : isFetching ? (
        <ActivityIndicator size="small" accessibilityLabel={strings.loading} />
      ) : null}
      {data?.sections.length === 0 && data.topics.length === 0 ? (
        <Text variant="bodyMedium" style={[styles.empty, { color: colors.onSurfaceVariant }]}>
          {strings.subscriptions.empty}
        </Text>
      ) : null}
    </Drawer.Section>
  );
}

interface RowProps {
  icon: string;
  kind: string;
  name: string;
  unread: boolean;
  /** Shown while there are new posts. */
  unreadButton?: ReactNode;
  onPress: () => void;
}

function Row({ icon, kind, name, unread, unreadButton, onPress }: RowProps) {
  const { subscriptions } = useStrings();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <TouchableRipple
        accessibilityRole="button"
        accessibilityLabel={[name, kind, unread && subscriptions.newPosts].filter(Boolean).join(', ')}
        style={styles.main}
        onPress={onPress}
      >
        <View style={styles.content}>
          <Icon source={icon} size={20} color={colors.onSurfaceVariant} />
          <Text
            variant="bodyMedium"
            numberOfLines={2}
            style={[styles.name, { color: colors.onSurfaceVariant }, unread && styles.unread]}
          >
            {name}
          </Text>
        </View>
      </TouchableRipple>
      {unread ? unreadButton : null}
    </View>
  );
}

function SectionRow({ section, onLeave }: { section: SubscribedSection; onLeave: () => void }) {
  const strings = useStrings();
  const { id, name, unread } = section;
  return (
    <Row
      icon="folder-outline"
      kind={strings.subscriptions.section}
      name={name}
      unread={unread}
      onPress={() => {
        onLeave();
        openForum(id, name);
      }}
    />
  );
}

function TopicRow({ topic, onLeave }: { topic: SubscribedTopic; onLeave: () => void }) {
  const strings = useStrings();
  const openTopic = useOpenTopic(topic);
  const open: typeof openTopic = (position) => {
    onLeave();
    openTopic(position);
  };
  const { title, unread } = topic;
  return (
    <Row
      icon="message-text-outline"
      kind={strings.subscriptions.topic}
      name={title}
      unread={unread}
      unreadButton={<FirstUnreadButton topic={topic} onOpen={open} />}
      onPress={() => open()}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  main: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 28,
    paddingVertical: 8,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1 },
  unread: { fontWeight: 'bold' },
  empty: { paddingHorizontal: 28 },
});
