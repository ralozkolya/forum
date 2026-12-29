import { act, fireEvent, screen, userEvent } from '@testing-library/react-native';
import { Keyboard } from 'react-native';

import { FormatToolbar } from '@/components/posting/FormatToolbar';
import { addTag } from '@/lib/bbcode';
import { settings } from '@/lib/settings';
import { renderWithProviders } from '@/lib/testing/render';

const LINGER_MS = 1500;
const WINDOW_WIDTH = 750;
const form = {
  tags: ['B', 'I', 'YOUTUBE', 'FBV2', 'TWITTER', 'TIKTOK'],
  emoticons: [{ code: ':yes:', url: 'https://forum.ge/html/emoticons/yes.gif' }],
  emoticonsUrl: null,
};
const onEdit = jest.fn();
const button = (name: string) => screen.getByRole('button', { name });
const hint = () => screen.queryByTestId('button-hint');
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const show = (disabled = false) =>
  renderWithProviders(<FormatToolbar form={form} disabled={disabled} onEdit={onEdit} />);

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
});
afterEach(() => jest.useRealTimers());

test('the embeds follow YouTube', async () => {
  await show();
  expect(screen.getAllByRole('button').map((item) => item.props.accessibilityLabel)).toEqual([
    'Emoticons',
    'Bold',
    'Italic',
    'YouTube',
    'Facebook video',
    'Tweet',
    'TikTok video',
  ]);
});

test.each(['Emoticons', 'Bold', 'YouTube', 'Facebook video', 'Tweet', 'TikTok video'])(
  'holding %s shows its name for a while and does nothing else',
  async (name) => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await show();
    await user.longPress(button(name));
    expect(hint()).toHaveTextContent(name);
    await wait(LINGER_MS - 1);
    expect(hint()).toBeOnTheScreen();
    await wait(1);
    expect(hint()).toBeNull();
    expect(onEdit).not.toHaveBeenCalled();
    expect(dismiss).not.toHaveBeenCalled();
    expect(screen.queryByTestId('posting-address')).toBeNull();
    expect(screen.queryByTestId('emoticons')).toBeNull();
  },
);

test('the name stays for as long as the button is held', async () => {
  await show();
  await fireEvent(button('Bold'), 'longPress', { nativeEvent: { pageX: 100 } });
  await wait(10 * LINGER_MS);
  expect(hint()).toHaveTextContent('Bold');
});

test('a tap edits, without a hint, and removes one that is still there', async () => {
  await show();
  await user.longPress(button('Italic'));
  await user.press(button('Bold'));
  expect(hint()).toBeNull();
  expect(onEdit).toHaveBeenCalledTimes(1);
  const edit = onEdit.mock.calls[0][0] as (...args: unknown[]) => unknown;
  const selection = { start: 0, end: 1 };
  expect(edit('ა', selection)).toEqual(addTag('ა', selection, 'B'));
});

test('scrolling the toolbar removes the hint', async () => {
  await show();
  await user.longPress(button('Bold'));
  await fireEvent(screen.getByTestId('format-toolbar'), 'scrollBeginDrag');
  expect(hint()).toBeNull();
});

test('the hint is above the button and grows away from the nearer edge', async () => {
  await show();
  const hold = (pageX: number) =>
    fireEvent(button('Bold'), 'longPress', { nativeEvent: { pageX } });
  await hold(10);
  expect(hint()).toHaveStyle({ bottom: '100%', alignItems: 'flex-start', paddingLeft: 8 });
  await hold(200);
  expect(hint()).toHaveStyle({ alignItems: 'flex-start', paddingLeft: 176 });
  await hold(WINDOW_WIDTH - 10);
  expect(hint()).toHaveStyle({ alignItems: 'flex-end', paddingRight: 8 });
});

test('a disabled toolbar neither acts nor hints', async () => {
  await show(true);
  await user.press(button('Bold'));
  await user.longPress(button('Bold'));
  expect(onEdit).not.toHaveBeenCalled();
  expect(hint()).toBeNull();
});

test('hints are in Georgian too', async () => {
  await settings.set('language', 'ka');
  await show();
  await user.longPress(button('ტვიტი'));
  expect(hint()).toHaveTextContent('ტვიტი');
});
