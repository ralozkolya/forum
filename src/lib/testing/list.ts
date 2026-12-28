import { act, fireEvent, screen } from '@testing-library/react-native';

const CONTENT = 100_000;
const VIEWPORT = 10_000;

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));

// Gives a virtualised list a layout tall enough to render all its rows, which it does in batches.
export async function renderAllRows(testID: string) {
  const layout = { x: 0, y: 0, width: 400, height: VIEWPORT };
  await fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout } });
  await fireEvent(screen.getByTestId(testID), 'contentSizeChange', 400, CONTENT);
  let before = -1;
  for (let rows = countCells(testID); rows !== before; rows = countCells(testID)) {
    before = rows;
    await settle();
  }
}

export async function scrollToEnd(testID: string) {
  await fireEvent.scroll(screen.getByTestId(testID), {
    nativeEvent: {
      contentOffset: { x: 0, y: CONTENT - VIEWPORT },
      contentSize: { width: 400, height: CONTENT },
      layoutMeasurement: { width: 400, height: VIEWPORT },
    },
  });
  await settle();
}

function countCells(testID: string): number {
  return screen.getByTestId(testID).queryAll(() => true).length;
}
