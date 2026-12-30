import { fireEvent, screen } from '@testing-library/react-native';

export const pressMenuButton = (label: string) => fireEvent.press(screen.getByLabelText(label));

// The items of an open menu count as hidden: Paper shows them only once it has measured the menu.
export const menuItems = () => screen.queryAllByRole('menuitem', { includeHiddenElements: true });

export const menuItem = (name: string) =>
  screen.getByRole('menuitem', { name, includeHiddenElements: true });

/** Opens the dropdown row with this title and chooses an option. */
export async function chooseInDropdown(title: string, option: string) {
  await pressMenuButton(title);
  await fireEvent.press(menuItem(option));
}
