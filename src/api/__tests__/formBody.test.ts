import { plainFileName } from '../formBody';

test.each([
  ['IMG_2026 (1).JPG', 'IMG_2026_1.jpg'],
  ['ფოტო.png', 'file.png'],
  ['ჩემი doc.final.pdf', 'doc.final.pdf'],
  ['notes', 'notes'],
  ['.png', 'file.png'],
  ['name.', 'name'],
  ['a.ფაილი', 'a'],
  ['', 'file'],
])('%s is sent as %s', (name, plain) => {
  expect(plainFileName(name)).toBe(plain);
  expect(encodeURIComponent(plain)).toBe(plain);
});
