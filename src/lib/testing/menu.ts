import { act, fireEvent, screen } from '@testing-library/react-native';

// A Paper menu plays its closing animation on mount and loses a press made before that ends (16 ms
// in the React Native mock).
export async function pressMenuButton(label: string) {
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  await fireEvent.press(screen.getByLabelText(label));
}
