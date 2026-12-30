import type { QueryClient } from '@tanstack/react-query';

import { signIn, signOut, type Credentials, type SignInResult } from '@/api/auth';

import { clearDrafts } from './drafts';
import { getStrings } from './i18n';
import { clearMessages } from './messages';
import { openVerification } from './navigation';
import { runsOnlyWhenAsked } from './queryClient';
import { snackbarMessage } from './store';
import { clearSubscriptions } from './subscriptions';

// Members and guests are served different pages. A reset, unlike an invalidation, also drops what
// the other session saw and reloads only the first page of a list.
const reloadAll = (client: QueryClient) => {
  // These are never repeated without being asked for. The forms are kept per member.
  client.removeQueries({ predicate: runsOnlyWhenAsked, type: 'inactive' });
  clearMessages(client);
  clearSubscriptions(client);
  void client.resetQueries({ predicate: (query) => !runsOnlyWhenAsked(query) });
};

export async function signInAndReload(
  client: QueryClient,
  credentials: Credentials,
  signal: AbortSignal,
): Promise<SignInResult> {
  const result = await signIn(credentials, signal);
  if (result.kind === 'signedIn') reloadAll(client);
  return result;
}

export async function signOutAndReload(client: QueryClient): Promise<void> {
  const result = await signOut();
  if (result.kind === 'signedOut') {
    clearDrafts();
    reloadAll(client);
    snackbarMessage.set(getStrings().auth.signedOut);
  } else if (result.kind === 'blocked' && !result.afterVerification) {
    openVerification(result.url);
  } else {
    snackbarMessage.set(getStrings().auth.signOutFailed);
  }
}
