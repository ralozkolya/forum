import { Stack, useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { profileUrl } from '@/api';
import { memberSession } from '@/api/memberSession';
import { OverflowMenu } from '@/components/OverflowMenu';
import { ProfileDetails } from '@/components/ProfileDetails';
import { ErrorState, InlineError, LoadingState } from '@/components/states';
import { useAddContact } from '@/hooks/useAddContact';
import { useManualRefresh } from '@/hooks/useManualRefresh';
import { isSameMember, useMessageLink } from '@/hooks/useMessageLink';
import { useProfile } from '@/hooks/useProfile';
import { useStrings } from '@/lib/i18n';
import { openInBrowser, openMessageForm, shareUrl } from '@/lib/navigation';
import { useStore } from '@/lib/store';

export default function ProfileScreen() {
  const strings = useStrings();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; name?: string }>();
  const id = Number(params.id);
  const member = useStore(memberSession.store);
  const query = useProfile(id);
  const { data, error } = query;
  const { refreshing, onRefresh } = useManualRefresh(query.refetch);

  const title = data?.name ?? params.name ?? strings.profile.title;
  const url = profileUrl(id);
  const isOwn = member !== null && isSameMember(member, { id, name: title });
  const messageLink = useMessageLink(data?.messageUrl ?? null, { id, name: title });
  const addToContacts = useAddContact(data?.contactUrl ?? null, { id, name: title });

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <OverflowMenu
              actions={[
                ...(messageLink
                  ? [
                      {
                        title: strings.messages.sendMessage,
                        icon: 'email',
                        onPress: () => openMessageForm(messageLink),
                      },
                    ]
                  : []),
                ...(addToContacts
                  ? [
                      {
                        title: strings.profile.addContact,
                        icon: 'account-plus',
                        onPress: addToContacts,
                      },
                    ]
                  : []),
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
            <ProfileDetails profile={data} isOwn={isOwn} />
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
