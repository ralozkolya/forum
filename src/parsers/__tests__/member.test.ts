import fs from 'node:fs';
import path from 'node:path';

import {
  guestHome,
  loginPage,
  logoutPage,
  MEMBER,
  signedInPage,
  signedOutPage,
  withUserBar,
  wrongPasswordPage,
} from '@/lib/testing/forumAccount';

import { fixture } from '../../../fixtures/load';
import { parseLoginForm, parseLogoutForm, parseSessionMarker } from '../member';

const LOGOUT = "<a href='https://forum.ge/?act=Login&amp;CODE=03'>Log Out</a>";

test('every saved page is a guest page, except error pages, which do not say', () => {
  const pages = ['home', 'forum', 'topic'].flatMap((folder) =>
    fs.readdirSync(path.join(process.cwd(), 'fixtures', folder)).map((file) => `${folder}/${file}`),
  );
  expect(pages).toHaveLength(30);
  for (const page of pages) {
    const html = fixture(page);
    const isError = /<title>\s*ფორუმის შეტყობინება/.test(html);
    expect([page, parseSessionMarker(html)]).toEqual([page, isError ? null : { kind: 'guest' }]);
  }
});

test.each(['home', 'forum', 'topic-poll', 'topic-last', 'own-profile'])(
  'the member page %s names the member and the logout link',
  (name) => {
    expect(parseSessionMarker(fixture(`member/${name}.html`))).toEqual({
      kind: 'member',
      member: MEMBER,
      logoutHref: 'https://forum.ge/?act=Login&CODE=03',
    });
  },
);

test('pages around signing in and out tell guests from pages that do not say', () => {
  expect(parseSessionMarker(loginPage())).toEqual({ kind: 'guest' });
  expect(parseSessionMarker(wrongPasswordPage())).toEqual({ kind: 'guest' });
  for (const page of [signedInPage(), logoutPage(), signedOutPage(), fixture('member/no-permission.html')]) {
    expect(parseSessionMarker(page)).toBeNull();
  }
});

test('the older profile link works, and an image link is not taken for the name', () => {
  const bar = `<a href='?showuser=5'><img src='a.gif' /></a>
    <a href='https://forum.ge/?act=Profile&amp;CODE=03&amp;MID=5'>ნინო &amp; co</a> ${LOGOUT}`;
  expect(parseSessionMarker(withUserBar(bar))).toMatchObject({
    member: { id: 5, name: 'ნინო & co' },
  });
});

test('a session without a readable name is still a session', () => {
  expect(parseSessionMarker(withUserBar(LOGOUT))).toMatchObject({
    kind: 'member',
    member: null,
  });
});

test('links outside the user bar do not count', () => {
  const forged = guestHome().replace(/<\/body>|$/, `<a href='?showuser=5'>x</a>${LOGOUT}$&`);
  expect(parseSessionMarker(forged)).toEqual({ kind: 'guest' });
  expect(parseSessionMarker(`<p>${LOGOUT}</p>`)).toBeNull();
});

test('reads the login form with its hidden fields', () => {
  expect(parseLoginForm(loginPage())).toEqual({
    action: 'https://forum.ge/?s=00000000000000000000000000000000&act=Login&CODE=01',
    hidden: [['referer', '']],
  });
  expect(parseLoginForm(guestHome())).toBeNull();
  expect(parseLoginForm(loginPage().replace("'PassWord'", "'pw'"))).toBeNull();
});

test('the form is served again after a wrong password', () => {
  expect(parseLoginForm(wrongPasswordPage())?.action).toBe('https://forum.ge/?act=Login&CODE=01');
});

test('reads the form that confirms signing out, and not the one that cancels', () => {
  expect(parseLogoutForm(logoutPage())).toEqual({
    action: '?act=Login&CODE=03',
    fields: [['rl', 'Logout']],
  });
  expect(parseLogoutForm(signedOutPage())).toBeNull();
});
