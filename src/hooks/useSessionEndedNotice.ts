import { useEffect } from 'react';

import { memberSession } from '@/api/memberSession';
import { getStrings } from '@/lib/i18n';
import { clearMessages } from '@/lib/messages';
import { queryClient } from '@/lib/queryClient';
import { snackbarMessage } from '@/lib/store';
import { clearSubscriptions } from '@/lib/subscriptions';

export function useSessionEndedNotice() {
  useEffect(
    () =>
      memberSession.onEnded(() => {
        clearMessages(queryClient);
        clearSubscriptions(queryClient);
        snackbarMessage.set(getStrings().auth.sessionEnded);
      }),
    [],
  );
}
