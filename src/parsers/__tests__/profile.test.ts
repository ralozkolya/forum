import { parseProfile } from '../profile';
import { fixture } from '../../../fixtures/load';

const html = (name: string) => fixture(`profile/${name}.html`);
const profile = (name: string) => parseProfile(html(name));

test('a moderator with a website, a handle and a signature', () => {
  expect(profile('moderator')).toEqual({
    name: 'user548',
    title: 'XfhcjtoZZ.Tj',
    group: 'Moderators',
    avatarUrl: 'https://forum.ge/avatars/av-9000548.gif',
    activity: {
      postCount: 31238,
      postsPerDay: 4.2,
      joined: Date.parse('2008-05-13'),
      // Not the commented-out "Last Activity" row above it.
      lastPostAt: Date.parse('2017-04-01T22:16:00Z'),
      mostActiveIn: { forum: { id: 9002, name: 'წრლლყთდდ ცღაწნჭკჭჩჩ' }, postCount: 87 },
      online: false,
    },
    information: {
      website: 'https://example.com/link-87',
      birthday: Date.parse('1969-10-04'),
      location: null,
      interests: null,
      gender: 'მამრობითი',
    },
    contact: { skype: 'uvq_vpv3556', icq: null, yahoo: null, msn: null },
    signature: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: '"ოლშწდ შთწჰჭჯტ ლფკმგნ ეჭჯშ, ზრბ ხჩტაჰ დღიყ ბტგუჰინ იჯგძს!"' }],
      },
    ],
    messageUrl: expect.stringMatching(/act=Msg&CODE=4&MID=9000548$/),
  });
});

test('a member with a location and interests', () => {
  const { information, contact, activity } = profile('member');
  expect(information).toEqual({
    website: null,
    birthday: Date.parse('1988-05-11'),
    location: 'Zhnyhk GO',
    interests: 'ბფლჯკღქკ, იტხბომთჩ, mzsaeogod-rcjyxkh, თჩღჯკ წრლხთძწბწ.',
    gender: 'მამრობითი',
  });
  expect(contact).toEqual({ skype: null, icq: null, yahoo: null, msn: null });
  expect(activity.postsPerDay).toBe(0);
});

test('a member who is online and hides the gender', () => {
  const { activity, avatarUrl, information, signature, title } = profile('online');
  expect(activity.online).toBe(true);
  expect(information.gender).toBe('არ ვამხელ');
  expect([avatarUrl, signature, title]).toEqual([null, null, null]);
});

test('a member who never posted has no value where the page has none', () => {
  expect(profile('sparse')).toEqual({
    name: 'user550',
    title: null,
    group: 'Registered',
    avatarUrl: null,
    activity: {
      postCount: 0,
      postsPerDay: null,
      joined: Date.parse('2012-02-06'),
      lastPostAt: null,
      mostActiveIn: null,
      online: false,
    },
    information: {
      website: null,
      birthday: Date.parse('1983-11-28'),
      location: null,
      interests: null,
      gender: 'მამრობითი',
    },
    contact: { skype: null, icq: null, yahoo: null, msn: null },
    signature: null,
    messageUrl: expect.stringMatching(/act=Msg&CODE=4&MID=9000550$/),
  });
});

const withValue = (label: string, value: string) =>
  html('sparse').replace(
    new RegExp(`(<b>${label}</b></td>\\s*<td[^>]*>)[\\s\\S]*?(</td>)`),
    (_, before, after) => before + value + after,
  );

test.each([
  ['ICQ Number', 'icq', '123456'],
  ['Yahoo Identity', 'yahoo', 'made_up'],
  ['MSN Identity', 'msn', 'made&#64;example.com'],
] as const)('reads %s', (label, key, value) => {
  const { contact } = parseProfile(withValue(label, value));
  expect(contact[key]).toBe(value.replace('&#64;', '@'));
});

test.each(['http://', 'example.com', 'javascript:void(0)'])('%s is not a website', (href) => {
  const page = withValue('საწყისი გვერდი', `<a href='${href}'>${href}</a>`);
  expect(parseProfile(page).information.website).toBeNull();
});

test('a signature with a table is read to its end', () => {
  const page = withValue('ხელმოწერა', '<table><tr><td>one</td></tr></table>two');
  expect(JSON.stringify(parseProfile(page).signature)).toMatch(/one.*two/);
});

test("a member's own profile has no signature made of the warning level", () => {
  const own = fixture('member/own-profile.html');
  expect(parseProfile(own)).toMatchObject({ name: 'user551', group: 'Registered', signature: null });
  const signed = own.replace(/(<b>ხელმოწერა<\/b><\/td>\s*<td[^>]*>)/, '$1mine');
  expect(JSON.stringify(parseProfile(signed).signature)).toMatch(/^[^%]*"mine"[^%]*$/);
});

test('a missing profile and a foreign page throw', () => {
  expect(() => profile('invalid')).toThrow(expect.objectContaining({ kind: 'not_found' }));
  expect(() => parseProfile(fixture('home/home.html'))).toThrow(
    expect.objectContaining({ kind: 'parse' }),
  );
});
