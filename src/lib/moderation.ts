import type { QueryClient } from '@tanstack/react-query';

import { setIgnored, type IgnoreChange, type IgnoreResult } from '@/api/moderation';

import { getStrings } from './i18n';
import { snackbarMessage } from './store';

export const IGNORED_MEMBERS_KEY = ['ignored-members'];

export async function setIgnoredAndReload(
  client: QueryClient,
  change: IgnoreChange,
): Promise<IgnoreResult> {
  const result = await setIgnored(change);
  if (result.kind === 'changed') {
    client.setQueryData(IGNORED_MEMBERS_KEY, result.members);
    void client.invalidateQueries({ queryKey: ['topic'] });
    const { ignored, unignored } = getStrings().moderation;
    snackbarMessage.set((change.ignored ? ignored : unignored)(change.member.name));
  }
  return result;
}
