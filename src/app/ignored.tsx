import { Stack } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet } from 'react-native';
import { Button, List } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { memberSession } from '@/api/memberSession';
import { EmptyState, ErrorState, InlineError, LoadingState } from '@/components/states';
import { useIgnoredMembers } from '@/hooks/useIgnoredMembers';
import { useIgnoring, type Ignoring } from '@/hooks/useIgnoring';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { formatCalendarDate, formatCompactNumber } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { openProfile } from '@/lib/navigation';
import { useStore } from '@/lib/store';
import type { IgnoredMember } from '@/models/types';

export default function IgnoredMembersScreen() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const isMember = useStore(memberSession.store) !== null;
  const query = useIgnoredMembers();
  const { data, error } = query;
  const ignoring = useIgnoring();
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);

  return (
    <>
      <Stack.Screen options={{ title: strings.moderation.ignoredMembers }} />
      {!isMember ? (
        <EmptyState message={strings.errors.no_permission} />
      ) : data ? (
        <>
          {error ? (
            <InlineError message={strings.refreshFailed} error={error} onRetry={onRefresh} />
          ) : null}
          <FlatList
            testID="ignored-members"
            data={data}
            keyExtractor={({ id }) => String(id)}
            renderItem={({ item }) => <MemberRow member={item} ignoring={ignoring} />}
            ListEmptyComponent={<EmptyState message={strings.moderation.noIgnoredMembers} />}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom }]}
          />
        </>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void query.refetch()} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}

function MemberRow({ member, ignoring }: { member: IgnoredMember; ignoring: Ignoring }) {
  const strings = useStrings();
  const { id, name, joined, postCount, toggleUrl } = member;
  const { change, changing } = ignoring;
  const details = [
    joined === null ? null : `${strings.profile.joined}: ${formatCalendarDate(joined, strings)}`,
    postCount === null ? null : strings.home.posts(formatCompactNumber(postCount), postCount),
  ];
  return (
    <List.Item
      title={name}
      description={details.filter(Boolean).join(' · ')}
      onPress={() => openProfile(id, name)}
      right={() => (
        <Button
          style={styles.button}
          accessibilityLabel={`${strings.moderation.stopIgnoring}: ${name}`}
          loading={changing === id}
          disabled={changing !== null}
          onPress={() => change({ member: { id, name }, link: toggleUrl, ignored: false })}
        >
          {strings.moderation.stopIgnoring}
        </Button>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  button: { alignSelf: 'center' },
});
