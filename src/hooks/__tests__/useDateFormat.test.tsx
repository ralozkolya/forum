import { act, renderHook } from '@testing-library/react-native';

import { memberSession } from '@/api/memberSession';
import { useDateFormat } from '@/hooks/useDateFormat';
import { formatDateTime } from '@/lib/format';
import { settings } from '@/lib/settings';

const DATE = Date.UTC(2026, 0, 10, 21, 30);

afterEach(async () => {
  await act(() => memberSession.set(null));
  await act(() => settings.set('timeZone', 'device'));
});

test("forum time is Tbilisi's for a guest and the member's own when signed in", async () => {
  await act(() => settings.set('timeZone', 'forum'));
  const { result } = await renderHook(() => useDateFormat());
  expect(formatDateTime(DATE, result.current)).toBe('Jan 11, 2026, 01:30');

  await act(() => memberSession.set({ id: 7, name: 'nino', utcOffset: 60 }));
  expect(formatDateTime(DATE, result.current)).toBe('Jan 10, 2026, 22:30');

  await act(() => memberSession.set(null));
  expect(formatDateTime(DATE, result.current)).toBe('Jan 11, 2026, 01:30');
});
