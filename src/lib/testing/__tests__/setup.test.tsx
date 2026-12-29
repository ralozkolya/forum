import { render, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

const DELAY = 10;

function UpdatesLater() {
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setUpdated(true), DELAY);
    return () => clearTimeout(timer);
  }, []);
  return <Text>{updated ? 'updated' : 'first'}</Text>;
}

let consoleError: jest.SpyInstance;
beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  const logged = consoleError.mock.calls;
  consoleError.mockRestore();
  expect(logged).toEqual([]);
});

test('a timer that is due when a test ends does not update the screen', async () => {
  await render(<UpdatesLater />);
  expect(screen.getByText(/first|updated/)).toBeOnTheScreen();
  // Keeps the thread busy, as a slow machine does.
  const start = Date.now();
  while (Date.now() - start < 3 * DELAY);
});
