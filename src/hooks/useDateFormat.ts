import { memberSession } from '@/api/memberSession';
import type { DateFormat } from '@/lib/format';
import { useStrings } from '@/lib/i18n';
import { useSetting } from '@/lib/settings';
import { useStore } from '@/lib/store';

/** Pass the result to the format functions, so that text on screen follows the settings. */
export function useDateFormat(): DateFormat {
  const strings = useStrings();
  const clock24 = useSetting('clock24');
  const relativeTimes = useSetting('relativeTimes');
  const timeZone = useSetting('timeZone');
  const forumUtcOffset = useStore(memberSession.store)?.utcOffset;
  return { strings, clock24, relativeTimes, timeZone, forumUtcOffset };
}
