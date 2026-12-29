import { useEffect, useRef, useState } from 'react';
import type { FlatList } from 'react-native';

const MAX_ATTEMPTS = 10;
const RETRY_MS = 100;

/** Opens a list at one of its rows. A row that is not laid out yet is approached in steps. */
export function useScrollToItem<T>(initialIndex: number) {
  const list = useRef<FlatList<T>>(null);
  const [index] = useState(initialIndex);
  const attempts = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (index > 0) list.current?.scrollToIndex({ index, animated: false });
    return () => clearTimeout(timer.current);
  }, [index]);

  return {
    ref: list,
    onScrollToIndexFailed: ({ averageItemLength }: { averageItemLength: number }) => {
      if (attempts.current >= MAX_ATTEMPTS) return;
      attempts.current++;
      list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
      timer.current = setTimeout(
        () => list.current?.scrollToIndex({ index, animated: false }),
        RETRY_MS,
      );
    },
    // Leaves the list to the user.
    onScrollBeginDrag: () => {
      attempts.current = MAX_ATTEMPTS;
      clearTimeout(timer.current);
    },
  };
}
