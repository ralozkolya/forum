import { Networking } from 'react-native';

import { clearCookies } from '../cookies';

const native = jest.spyOn(Networking, 'clearCookies');

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test.each([true, false])('cookies are cleared when the device answers %s', async (hadCookies) => {
  native.mockImplementation((callback) => callback(hadCookies));
  await expect(clearCookies()).resolves.toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});

test('a call that throws is a failure', async () => {
  native.mockImplementation(() => {
    throw new Error('No such module');
  });
  await expect(clearCookies()).resolves.toBe(false);
  expect(jest.getTimerCount()).toBe(0);
});

test('a device that never answers is not waited for', async () => {
  native.mockImplementation(() => {});
  const settled = jest.fn();
  void clearCookies().then(settled);
  await jest.advanceTimersByTimeAsync(1_999);
  expect(settled).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledWith(false);
});
