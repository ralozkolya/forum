import { load } from 'cheerio/slim';

import { ForumError, type Category, type ForumSummary, type HomePage } from '@/models/types';

import { unrecognisedPage } from './errorPage';
import { cleanText, queryId } from './html';
import { parseForumRow } from './shared';

export function parseHome(html: string): HomePage {
  const $ = load(html);
  const categories: Category[] = [];
  $('div.tableborder').each((_, element) => {
    const box = $(element);
    const heading = box.children('.maintitle').find('a[href*="c="]').first();
    const id = queryId(heading.attr('href'), 'c');
    if (id === null) return;
    const forums = box
      .find('tr')
      .toArray()
      .map((row) => parseForumRow($, $(row)))
      .filter((forum): forum is ForumSummary => forum !== null);
    categories.push({ id, name: cleanText(heading.text()), forums });
  });
  if (!categories.some((category) => category.forums.length > 0)) {
    throw unrecognisedPage(html, 'forum index');
  }
  return { categories };
}

export function parseCategory(html: string, id: number): Category {
  const category = parseHome(html).categories.find((candidate) => candidate.id === id);
  if (!category) throw new ForumError('parse', `Category ${id} is not on the returned page`);
  return category;
}
