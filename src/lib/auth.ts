import type { QueryClient } from '@tanstack/react-query';

import { signIn, signOut, type Credentials, type SignInResult } from '@/api/auth';

import { getStrings } from './i18n';
import { openVerification } from './navigation';
import { isSearchQuery } from './queryClient';
import { snackbarMessage } from './store';

// Members and guests are served different pages. A reset, unlike an invalidation, also drops what
// the other session saw and reloads only the first page of a list.
const reloadAll = (client: QueryClient) => {
  // Searches are never repeated without being asked for. The search form is kept per member.
  client.removeQueries({ predicate: isSearchQuery, type: 'inactive' });
  void client.resetQueries({ predicate: (query) => !isSearchQuery(query) });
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
    reloadAll(client);
    snackbarMessage.set(getStrings().auth.signedOut);
  } else if (result.kind === 'blocked' && !result.afterVerification) {
    openVerification(result.url);
  } else {
    snackbarMessage.set(getStrings().auth.signOutFailed);
  }
}
