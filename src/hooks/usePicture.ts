import { NavigationContext } from 'expo-router/react-navigation';
import { use, useEffect, useState } from 'react';

import {
  cachedPicture,
  forgetPictureFailure,
  isForumPicture,
  pictureRound,
  recoverPicture,
  rejectPicture,
} from '@/api/picture';
import { useStore } from '@/lib/store';

interface Picture {
  url: string;
  round: number;
  /** Null while there is nothing to show. */
  uri: string | null;
  recovering: boolean;
}

const firstAttempt = (url: string, round: number): Picture => ({
  url,
  round,
  uri: cachedPicture(url) ?? url,
  recovering: false,
});

/**
 * What to give an expo-image `Image`. A picture of the forum that fails to load is fetched the way
 * pages are, and one that fails for good is tried again when the browser check is passed, on a
 * refresh and when its screen is shown again.
 */
export function usePicture(url: string) {
  const round = useStore(pictureRound);
  // Undefined in dialogs and the image viewer, which are mounted anew each time they are shown.
  const navigation = use(NavigationContext);
  const [picture, setPicture] = useState(() => firstAttempt(url, round));
  const canRetry = picture.uri === null && isForumPicture(url);
  if (picture.url !== url || (canRetry && picture.round !== round)) {
    setPicture(firstAttempt(url, round));
  }

  useEffect(() => {
    if (!canRetry) return;
    return navigation?.addListener('focus', () => {
      forgetPictureFailure(url);
      setPicture(firstAttempt(url, round));
    });
  }, [canRetry, navigation, url, round]);

  const onError = () => {
    if (picture.uri === null) return;
    const wasRecovered = picture.uri !== url;
    const missing: Picture = {
      url,
      round,
      uri: null,
      recovering: !wasRecovered && isForumPicture(url),
    };
    setPicture(missing);
    if (wasRecovered) rejectPicture(url);
    if (!missing.recovering) return;
    void recoverPicture(url).then((uri) =>
      setPicture((current) =>
        current === missing ? { ...missing, uri, recovering: false } : current,
      ),
    );
  };

  return {
    source: picture.uri === null ? null : { uri: picture.uri },
    recovering: picture.recovering,
    onError,
  };
}
