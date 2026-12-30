import { firstFitting, SHRINK_STEPS } from '../shrinkPicture';

jest.mock('expo-file-system', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));

test('every step is smaller and coarser than the one before', () => {
  SHRINK_STEPS.slice(1).forEach(({ longSide, quality }, index) => {
    expect(longSide).toBeLessThan(SHRINK_STEPS[index].longSide);
    expect(quality).toBeLessThan(SHRINK_STEPS[index].quality);
  });
});

test('the first step that fits exactly is the last one tried', async () => {
  const sizes = [30, 11, 10, 5];
  const encode = jest.fn(async () => new Uint8Array(sizes.shift() ?? 0));
  await expect(firstFitting(10, encode)).resolves.toHaveLength(10);
  expect(encode.mock.calls).toEqual(SHRINK_STEPS.slice(0, 3).map((step) => [step]));
});

test('gives up after the last step', async () => {
  const encode = jest.fn(async () => new Uint8Array(11));
  await expect(firstFitting(10, encode)).resolves.toBeNull();
  expect(encode).toHaveBeenCalledTimes(SHRINK_STEPS.length);
});
