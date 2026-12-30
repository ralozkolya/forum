import { useState } from 'react';

import { retryPictures } from '@/api/picture';

// Drives RefreshControl from user pulls only, so background refetches do not show the spinner.
export function useManualRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    retryPictures();
    void refetch().finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
