import { load } from 'cheerio/slim';

import type {
  AttachmentField,
  BlockNode,
  EditorTools,
  Emoticon,
  FormField,
  PostingField,
  PostingForm,
} from '@/models/types';

import { parsePostBody } from './body';
import { cleanText, decodeEntities, parseCount, type Dom, type Selection } from './html';
import { secureUrl } from './url';

// What the "Show All" link below the form's emoticons runs.
const SHOW_ALL_EMOTICONS = /function emo_pop\(\)\s*\{\s*window\.open\('([^']+)'/;
const BUTTONS = ['submit', 'preview'];

/** One of the form's fields for the member's text. */
export function fieldOf(input: Selection): PostingField | null {
  const name = input.attr('name');
  if (!name) return null;
  return {
    name,
    // The parser leaves the entities in a textarea as they are.
    value: input.is('textarea') ? decodeEntities(input.text()) : (input.attr('value') ?? ''),
    maxLength: parseCount(input.attr('maxlength') ?? '') || null,
  };
}

/** What pressing the button adds to the form. */
export function buttonOf(form: Selection, name: string): FormField | null {
  const input = form.find(`input[type="submit"][name="${name}"]`).first();
  return input.length > 0 ? [name, input.attr('value') ?? ''] : null;
}

/** What the form sends without the member doing anything, except for texts and buttons. */
export const defaultsOf = ($: Dom, form: Selection): FormField[] =>
  form
    .find('input[type="hidden"][name], input:is([type="checkbox" i], [type="radio"])[checked][name]')
    .toArray()
    // A browser sends "on" for a box without a value.
    .map((input): FormField => [$(input).attr('name') ?? '', $(input).attr('value') ?? 'on'])
    .filter(([name]) => !BUTTONS.includes(name));

export const editorToolsOf = ($: Dom, form: Selection, html: string): EditorTools => ({
  tags: form
    .find('input[type="button"]')
    .toArray()
    .map((input) => /^(?:simpletag\("(\w+)"\)|tag_(\w+)\(\))/.exec($(input).attr('onclick') ?? ''))
    .map((match) => (match?.[1] ?? match?.[2] ?? '').toUpperCase())
    .filter(Boolean),
  emoticons: form
    .find('a[href^="javascript:emoticon("]')
    .toArray()
    .map((link) => ({
      code: /emoticon\('(.*)'\)/.exec($(link).attr('href') ?? '')?.[1] ?? '',
      url: secureUrl($(link).find('img').attr('src')) ?? '',
    }))
    .filter(({ code, url }) => code && url),
  emoticonsUrl: SHOW_ALL_EMOTICONS.exec(html)?.[1] ?? null,
});

function attachmentOf(form: Selection): AttachmentField | null {
  const name = form.find('input[type="file" i][name]').first().attr('name');
  const maxBytes = parseCount(form.find('input[name="MAX_FILE_SIZE"]').attr('value') ?? '');
  return name && maxBytes ? { name, maxBytes } : null;
}

const SUBSCRIBE_BOX = 'enabletrack';

function subscribeBoxOf(form: Selection): PostingForm['subscribe'] {
  const box = form.find(`input[type="checkbox" i][name="${SUBSCRIBE_BOX}"]`).first();
  if (box.length === 0) return null;
  return { field: [SUBSCRIBE_BOX, box.attr('value') ?? 'on'], checked: box.is('[checked]') };
}

/** Null for a page without the form. */
export function parsePostingForm(html: string): PostingForm | null {
  const $ = load(html);
  const form = $('form[name="REPLIER"][method="post" i]').first();
  const field = (selector: string) => fieldOf(form.find(selector).first());
  const action = form.attr('action');
  const message = field('textarea[name="Post"]');
  const submit = buttonOf(form, 'submit');
  // Topics have a short form of the same name below the posts, without the code buttons.
  const isWhole = form.find('input[name="bbmode"]').length > 0;
  if (!action || !message || !submit || !isWhole) return null;
  return {
    action,
    fields: defaultsOf($, form).filter(([name]) => name !== SUBSCRIBE_BOX),
    submit,
    preview: buttonOf(form, 'preview'),
    subject: cleanText($('#navstrip a').last().text()),
    message,
    quote: field('textarea[name="QPost"]'),
    title: field('input[name="TopicTitle"]'),
    description: field('input[name="TopicDesc"]'),
    attachment: attachmentOf(form),
    subscribe: subscribeBoxOf(form),
    ...editorToolsOf($, form, html),
  };
}

/** The forum's page with all its emoticons. A code can stand there more than once. */
export function parseEmoticons(html: string): Emoticon[] {
  const $ = load(html);
  const found = new Map<string, Emoticon>();
  for (const row of $('tr').toArray()) {
    const cells = $(row).children('td');
    const code = cells.eq(0).text().trim();
    const url = secureUrl(cells.eq(1).find('img').attr('src'));
    if (code && url && !found.has(code)) found.set(code, { code, url });
  }
  return [...found.values()];
}

const PREVIEW_HEADING = 'Post Preview';
const FORM_START = /<form [^>]*name=['"]REPLIER['"]/;

/** What the page has between its breadcrumbs and the form: a preview, or what is wrong. */
function aboveForm(html: string): string {
  const start = html.search(/<div id=['"]navstrip['"]/);
  const end = html.search(FORM_START);
  return start < 0 || end < start ? '' : html.slice(start, end);
}

/** The forum's reason for showing the form again, or null when it gives none. */
export function parsePostingProblem(html: string): string | null {
  // The forum was never seen to answer this. The markup is that of its preview.
  const $ = load(aboveForm(html));
  const heading = $('div.tableborder > div.pformstrip')
    .filter((_, element) => cleanText($(element).text()) !== PREVIEW_HEADING)
    .first();
  return cleanText(heading.next().text()) || null;
}

// The quotes in a text close divs around it, so the page is cut up as text.
const PREVIEW = new RegExp(
  `<div class="pformstrip">${PREVIEW_HEADING}</div>\\s*<div class="row1"[^>]*>([\\s\\S]*)</div>\\s*</div>\\s*<br />`,
);

/** The text as the forum would show it, or null when the page has no preview. */
export function parsePreview(html: string): BlockNode[] | null {
  const preview = PREVIEW.exec(aboveForm(html));
  return preview && parsePostBody(preview[1]).body;
}
