import { Snackbar } from 'react-native-paper';

import { snackbarMessage, useStore } from '@/lib/store';

export function SnackbarHost() {
  const message = useStore(snackbarMessage);
  return (
    <Snackbar visible={message !== null} duration={4000} onDismiss={() => snackbarMessage.set(null)}>
      {message ?? ''}
    </Snackbar>
  );
}
