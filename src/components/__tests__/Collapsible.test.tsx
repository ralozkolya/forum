import { fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'react-native-paper';

import { Collapsible } from '@/components/Collapsible';
import { renderWithProviders } from '@/lib/testing/render';

const COLLAPSED = 100;

const report = (height: number) =>
  fireEvent(screen.getByTestId('content'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height } },
  });

const render = () =>
  renderWithProviders(
    <Collapsible collapsedHeight={COLLAPSED} fadeColor="rgb(16, 32, 48)" testID="content">
      <Text>content</Text>
    </Collapsible>,
  );

const hasToggle = () => screen.queryByText('Show more') !== null;

test('short content gets no toggle', async () => {
  await render();
  await report(60);
  expect(hasToggle()).toBe(false);
});

test('content within the tolerance is shown in full', async () => {
  await render();
  await report(120);
  expect(hasToggle()).toBe(false);
});

test('stays collapsed when the clamped view reports the clamp height', async () => {
  await render();
  // First measurement happens under the tolerance clamp, which a tall block fills.
  await report(130);
  expect(hasToggle()).toBe(true);
  for (let i = 0; i < 5; i++) {
    await report(COLLAPSED);
    expect(hasToggle()).toBe(true);
  }
});

test('stays collapsed when the clamped view reports its natural height', async () => {
  await render();
  await report(400);
  await report(400);
  expect(hasToggle()).toBe(true);
});

test('expands and collapses on demand without flipping back', async () => {
  await render();
  await report(130);
  await fireEvent.press(screen.getByText('Show more'));
  await report(400);
  expect(screen.getByText('Show less')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Show less'));
  await report(COLLAPSED);
  expect(hasToggle()).toBe(true);
});

test('fades the hidden part into the background only while collapsed', async () => {
  await render();
  expect(screen.queryByTestId('collapsible-fade')).toBeNull();
  await report(400);
  expect(screen.getByTestId('collapsible-fade')).toHaveStyle({
    height: 40,
    backgroundImage: 'linear-gradient(to bottom, rgba(16, 32, 48, 0), rgba(16, 32, 48, 1))',
  });
  await fireEvent.press(screen.getByText('Show more'));
  expect(screen.queryByTestId('collapsible-fade')).toBeNull();
});

test('follows content that grows or shrinks later', async () => {
  await render();
  await report(60);
  await report(400);
  expect(hasToggle()).toBe(true);
  await report(40);
  expect(hasToggle()).toBe(false);
});
