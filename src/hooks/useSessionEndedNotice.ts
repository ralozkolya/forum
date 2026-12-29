import { useEffect } from 'react';

import { memberSession } from '@/api/memberSession';
import { getStrings } from '@/lib/i18n';
import { snackbarMessage } from '@/lib/store';

export function useSessionEndedNotice() {
  useEffect(
    () => memberSession.onEnded(() => snackbarMessage.set(getStrings().auth.sessionEnded)),
    [],
  );
}
