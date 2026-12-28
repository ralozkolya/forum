import fs from 'node:fs';
import path from 'node:path';

import { load } from 'cheerio/slim';

import { queryClient } from '@/lib/queryClient';

test('parses forum links out of the saved home page', () => {
  const html = fs.readFileSync(path.join(process.cwd(), 'fixtures/home/home.html'), 'utf8');
  const $ = load(html);
  expect($('a[href*="showforum="]').length).toBeGreaterThan(30);
});

test('resolves the @/ alias', () => {
  expect(queryClient.getDefaultOptions().queries).toMatchObject({ staleTime: 60_000 });
});
