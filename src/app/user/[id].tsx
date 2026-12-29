import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { profileUrl } from '@/api';
import { OverflowMenu } from '@/components/OverflowMenu';
import { ProfileDetails } from '@/components/ProfileDetails';
import { ErrorState, InlineError, LoadingState } from '@/components/states';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { useProfile } from '@/hooks/useProfile';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, shareUrl } from '@/lib/navigation';

export default function ProfileScreen() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const id = Number(params.id);
  const query = useProfile(id);
  const { data, error } = query;
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);

  const title = data?.name ?? params.name ?? strings.profile.title;
  const url = profileUrl(id);

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <OverflowMenu
              actions={[
                {
                  title: strings.openInBrowser,
                  icon: 'open-in-new',
                  onPress: () => void openInBrowser(url),
                },
                {
                  title: strings.share,
                  icon: 'share-variant',
                  onPress: () => void shareUrl(url, title),
                },
              ]}
            />
          ),
        }}
      />
      {data ? (
        <>
          {error ? (
            <InlineError message={strings.refreshFailed} error={error} onRetry={onRefresh} />
          ) : null}
          <ScrollView
            testID="profile"
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            contentContainerStyle={{ paddingBottom: insets.bottom }}
          >
            <ProfileDetails profile={data} />
          </ScrollView>
        </>
      ) : error ? (
        <ErrorState
          error={error}
          url={url}
          notFoundMessage={strings.profile.notFound}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
