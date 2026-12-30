import fs from 'node:fs';
import path from 'node:path';

import { fixture } from '../../../fixtures/load';
import { load, scriptsInLinksAsText } from '../html';

const FIXTURES = path.join(process.cwd(), 'fixtures');
const pages = fs
  .readdirSync(FIXTURES, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.html'));

describe('a script opened inside a link', () => {
  const CUT_TITLE = '<script>(function(){var _=f...';
  const page = `<a href='?showtopic=1'>${CUT_TITLE}</a><p id='after'>შემდეგ</p>
    <script>document.write('<a href="?act=Help">Help</a>');</script><p id='last'>ბოლო</p>`;

  test('is read as the text it was typed as, and hides nothing after it', () => {
    const $ = load(page);
    expect($('a').first().text()).toBe(CUT_TITLE);
    expect($('#after').text()).toBe('შემდეგ');
    expect($('#last').text()).toBe('ბოლო');
  });

  test('is told from a script of the page that writes a link', () => {
    expect(load(page)('script')).toHaveLength(1);
  });

  test('is also text when the title is whole', () => {
    const $ = load(`<a href='?showtopic=1'><script>alert(1)</script></a><b>შემდეგ</b>`);
    expect($('script')).toHaveLength(0);
    expect($('a').text()).toBe('<script>alert(1)');
    expect($('b').text()).toBe('შემდეგ');
  });
});

test('there are pages to check', () => expect(pages.length).toBeGreaterThan(50));

test.each(pages)('no script of %s is taken for one in a link', (name) => {
  const html = fixture(name);
  expect(scriptsInLinksAsText(html)).toBe(html);
});
