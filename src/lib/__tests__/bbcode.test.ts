import {
  addEmbed,
  addEmoticon,
  addImage,
  addLink,
  addList,
  addTag,
  addYoutube,
  webAddress,
  type EmbedTag,
  type SimpleTag,
  type TextEdit,
} from '../bbcode';

/** Shows an edit as its text with the selection in ‹ ›, or the cursor as |. */
function show({ text, selection: { start, end } }: TextEdit): string {
  const middle = start === end ? '|' : `‹${text.slice(start, end)}›`;
  return text.slice(0, start) + middle + text.slice(end);
}

/** The reverse of `show`. */
function at(marked: string): [string, { start: number; end: number }] {
  const cursor = marked.indexOf('|');
  if (cursor >= 0) return [marked.replace('|', ''), { start: cursor, end: cursor }];
  const start = marked.indexOf('‹');
  return [marked.replace(/[‹›]/g, ''), { start, end: marked.indexOf('›') - 1 }];
}

test.each<SimpleTag>(['B', 'I', 'U', 'QUOTE', 'CODE', 'SPOILER', 'OFFTOPIC'])(
  '%s goes around the selection or the cursor',
  (tag) => {
    expect(show(addTag(...at('ერთი ‹ორი› სამი'), tag))).toBe(`ერთი [${tag}]‹ორი›[/${tag}] სამი`);
    expect(show(addTag(...at('ერთი |სამი'), tag))).toBe(`ერთი [${tag}]|[/${tag}]სამი`);
    expect(show(addTag(...at('|'), tag))).toBe(`[${tag}]|[/${tag}]`);
  },
);

test('tags can be put inside each other', () => {
  const { text, selection } = addTag(...at('‹ორი›'), 'B');
  expect(show(addTag(text, selection, 'I'))).toBe('[B][I]‹ორი›[/I][/B]');
});

test('positions are UTF-16 units, as text inputs report them', () => {
  expect(show(addTag('😀აბ', { start: 2, end: 3 }, 'B'))).toBe('😀[B]‹ა›[/B]ბ');
});

test('a selection outside the text or the wrong way round does no harm', () => {
  expect(show(addTag('აბ', { start: 9, end: 9 }, 'B'))).toBe('აბ[B]|[/B]');
  expect(show(addTag('აბ', { start: 2, end: 0 }, 'B'))).toBe('[B]‹აბ›[/B]');
});

const ADDRESS = 'https://example.com/a';

test('a link takes the selection as its text, or its own address to type over', () => {
  expect(show(addLink(...at('იხ. ‹აქ›.'), ADDRESS))).toBe(`იხ. [URL=${ADDRESS}]‹აქ›[/URL].`);
  expect(show(addLink(...at('იხ. |.'), ADDRESS))).toBe(`იხ. [URL=${ADDRESS}]‹${ADDRESS}›[/URL].`);
});

test('an image goes behind the selection, which is kept', () => {
  expect(show(addImage(...at('ა|ბ'), ADDRESS))).toBe(`ა[IMG]${ADDRESS}[/IMG]|ბ`);
  expect(show(addImage(...at('‹ა›ბ'), ADDRESS))).toBe(`ა[IMG]${ADDRESS}[/IMG]|ბ`);
});

test.each([
  ['https://www.youtube.com/watch?v=aB3dE6gH9jK', 'aB3dE6gH9jK'],
  ['https://m.youtube.com/watch?app=desktop&v=aB3dE6gH9jK&t=5', 'aB3dE6gH9jK'],
  ['https://youtu.be/aB3dE6gH9jK', 'https://youtu.be/aB3dE6gH9jK'],
  ['https://youtube.com/shorts/aB3dE6gH9jK', 'https://youtube.com/shorts/aB3dE6gH9jK'],
])('the YouTube address %s becomes %s', (address, content) => {
  expect(show(addYoutube(...at('|'), address))).toBe(`[YOUTUBE]${content}[/YOUTUBE]|`);
});

test.each<[EmbedTag, string]>([
  ['FBV2', 'https://www.facebook.com/some.page/videos/123?ref=share#a'],
  ['FBV2', 'https://fb.watch/aB3dE6/'],
  ['twitter', 'https://twitter.com/name/status/123'],
  ['tiktok', 'https://www.tiktok.com/@some.user/video/123?lang=en#a'],
  ['tiktok', 'https://vm.tiktok.com/aB3dE6/'],
])('%s goes behind the cursor or the selection with %s as given', (tag, address) => {
  const inserted = `[${tag}]${address}[/${tag}]|`;
  expect(show(addEmbed(...at('|'), tag, address))).toBe(inserted);
  expect(show(addEmbed(...at('ნახეთ |აქ'), tag, address))).toBe(`ნახეთ ${inserted}აქ`);
  expect(show(addEmbed(...at('‹ნახეთ› აქ'), tag, address))).toBe(`ნახეთ${inserted} აქ`);
});

test.each([
  'https://x.com/some_name/status/123',
  'http://www.x.com/some_name/status/123/',
  'https://mobile.x.com/some_name/status/123?s=20&t=a',
  'https://mobile.twitter.com/some_name/status/123#a',
  'https://twitter.com/some_name/status/123?ref_src=a#b',
  'https://x.com/some_name/status/123/photo/1',
])('the tweet %s is written as the forum expects it', (address) => {
  expect(show(addEmbed(...at('|'), 'twitter', address))).toBe(
    '[twitter]https://twitter.com/some_name/status/123[/twitter]|',
  );
});

test.each([
  'https://x.com/some_name?s=20',
  'https://x.com/some_name/status/12a',
  'https://x.com/i/web/status/123',
  'https://netflix.com/some_name/status/123',
  'https://example.com/?u=https://x.com/some_name/status/123',
])('%s is not a tweet and stays as it is', (address) => {
  expect(addEmbed('', { start: 0, end: 0 }, 'twitter', address).text).toBe(
    `[twitter]${address}[/twitter]`,
  );
});

test('a list has an item for every selected line, or an empty one', () => {
  expect(show(addList(...at('ა\n|')))).toBe('ა\n[LIST]\n[*]|\n[/LIST]\n');
  expect(show(addList(...at('‹ერთი\n\nორი›!')))).toBe(
    '[LIST]\n‹[*]ერთი\n[*]ორი›\n[/LIST]\n!',
  );
});

test('an emoticon has a space on both sides, as on the forum', () => {
  expect(show(addEmoticon(...at('გამარჯობა|!'), ':yes:'))).toBe('გამარჯობა :yes: |!');
  expect(show(addEmoticon(...at('‹ა›'), ':yes:'))).toBe('ა :yes: |');
});

test.each([
  [' https://example.com/a ', 'https://example.com/a'],
  ['http://example.com', 'http://example.com'],
  ['example.com/a', 'https://example.com/a'],
  ['https://example.com/ა[1] ბ', 'https://example.com/ა%5B1%5D%20ბ'],
  ['', null],
  ['https://', null],
  ['სიტყვა', null],
  ['javascript:alert(1)', null],
  ['ftp://example.com/a', null],
])('the input %j gives the address %j', (input, address) => {
  expect(webAddress(input)).toBe(address);
});
