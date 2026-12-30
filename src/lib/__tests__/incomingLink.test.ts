import { redirectSystemPath } from '@/app/+native-intent';
import { routeForIncomingLink } from '@/lib/incomingLink';

const S = 's=0123456789abcdef0123456789abcdef';
const home = (address: string) =>
  `/?link=${encodeURIComponent(encodeURIComponent(address))}`;

test.each([
  ['https://forum.ge/?showtopic=5', '/topic/5'],
  ['https://forum.ge?showtopic=5', '/topic/5'],
  ['http://www.forum.ge/index.php?showtopic=5&st=30', '/topic/5?offset=30'],
  ['HTTPS://Forum.ge/?showtopic=5&st=0', '/topic/5'],
  ['https://forum.ge/?showtopic=5&st=30&#entry123', '/topic/5?offset=30&post=123'],
  ['https://forum.ge/?showtopic=5&st=0&#entry123', '/topic/5?offset=0&post=123'],
  ['https://forum.ge/?showtopic=5#entry123', '/topic/5?post=123'],
  ['https://forum.ge/?showtopic=5&view=findpost&p=123', '/topic/5?post=123'],
  ['https://forum.ge/index.php?act=ST&f=1&t=2', '/topic/2'],
  [`https://forum.ge/?${S}&showtopic=5&st=15`, '/topic/5?offset=15'],
  ['https://forum.ge/?showforum=29', '/forum/29'],
  ['https://forum.ge/?showforum=29&st=40', '/forum/29'],
  ['https://forum.ge/?act=SC&c=36', '/category/36'],
  ['https://forum.ge/?showuser=7', '/user/7'],
])('%s opens %s', (address, route) => {
  expect(routeForIncomingLink(address)).toBe(route);
});

test.each([
  'https://forum.ge/',
  'https://forum.ge',
  'http://www.forum.ge/index.php',
  `https://forum.ge/?${S}`,
])('%s opens the home screen', (address) => {
  expect(routeForIncomingLink(address)).toBe('/');
});

test.each([
  'https://forum.ge/?act=Reg&CODE=00',
  'https://forum.ge/?act=Post&CODE=02&f=1&t=2',
  `http://www.forum.ge/index.php?${S}&act=Msg&CODE=01`,
])('the home screen is given the address of another forum page: %s', (address) => {
  expect(routeForIncomingLink(address)).toBe(home(address));
});

test.each([
  'https://example.com/?showtopic=1',
  'https://forum.ge.evil.example/?showtopic=1',
  'https://evilforum.ge/?showtopic=1',
  'https://forum.ge@evil.example/?showtopic=1',
  'https://user@forum.ge/?showtopic=1',
  'https://forum.ge\\@evil.example/?showtopic=1',
  'https://evil.example/https://forum.ge/?showtopic=1',
  '//forum.ge/?showtopic=1',
  '/?link=https://forum.ge/?act=Reg',
  '?showtopic=1',
  'forumclient://compose?link=https%3A%2F%2Fforum.ge%2F%3Fact%3DPost',
  'forumclient://report?url=https%3A%2F%2Fforum.ge%2F',
  'forumclient://?link=https%3A%2F%2Fforum.ge%2F%3Fact%3DReg',
  'forumclient://topic/5',
  'forumclient:///',
  'forumclient://expo-development-client/?url=http%3A%2F%2F192.168.1.2%3A8081',
  'exp://192.168.1.2:8081/--/',
  'exp://192.168.1.2:8081/--/compose?link=1',
  '',
  'garbage',
])('%s opens the plain home screen', (address) => {
  expect(routeForIncomingLink(address)).toBe('/');
});

describe('redirectSystemPath', () => {
  test('gives the route of the link', () => {
    const path = 'https://forum.ge/?showtopic=5&st=30';
    expect(redirectSystemPath({ path, initial: true })).toBe('/topic/5?offset=30');
    expect(redirectSystemPath({ path, initial: false })).toBe('/topic/5?offset=30');
  });

  test('opens the home screen when an address cannot be handled', () => {
    // Half of a surrogate pair, which cannot be percent-encoded.
    const path = 'https://forum.ge/?act=\ud800';
    expect(() => routeForIncomingLink(path)).toThrow();
    expect(redirectSystemPath({ path, initial: true })).toBe('/');
    expect(redirectSystemPath({ path: null as unknown as string, initial: true })).toBe('/');
  });
});
