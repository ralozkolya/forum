import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, type ViewStyle } from 'react-native';

import { PostBody } from '@/components/body/PostBody';
import { paragraph } from '@/lib/testing/builders';
import { renderWithProviders } from '@/lib/testing/render';
import type { BlockNode } from '@/models/types';

jest.mock('@/api', () => jest.requireActual('@/lib/testing/mockApi').mockApi);
jest.mock('expo-router', () => jest.requireActual('@/lib/testing/mockRouter').mockRouter);
jest.mock('react-native-webview', () => jest.requireActual('@/lib/testing/mockWebView').mockWebView);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

const renderBody = (...blocks: BlockNode[]) => renderWithProviders(<PostBody blocks={blocks} />);
const link = (href: string, text: string): BlockNode => ({
  type: 'paragraph',
  children: [{ type: 'link', href, children: [{ type: 'text', text }] }],
});
const image = (linkUrl: string | null = null): BlockNode => ({
  type: 'image',
  url: 'https://img.example/a.jpg',
  width: null,
  height: null,
  linkUrl,
  attachment: false,
});

test('applies text marks and keeps runs in one text', async () => {
  await renderBody({
    type: 'paragraph',
    children: [
      { type: 'text', text: 'plain ' },
      { type: 'text', text: 'loud', marks: { bold: true, underline: true, strike: true, scale: 1.5 } },
      { type: 'lineBreak' },
      { type: 'text', text: 'red', marks: { color: '#c00000', italic: true } },
      { type: 'text', text: 'invisible', marks: { color: '#ffffff' } },
    ],
  });
  expect(screen.getByText('plain loud\nredinvisible')).toBeOnTheScreen();
  expect(screen.getByText('loud')).toHaveStyle({
    fontWeight: '700',
    textDecorationLine: 'underline line-through',
    fontSize: 24,
  });
  expect(screen.getByText('red')).toHaveStyle({ color: '#c00000', fontStyle: 'italic' });
  expect(screen.getByText('invisible')).not.toHaveStyle({ color: '#ffffff' });
});

test('emoticon falls back to its code when the image fails', async () => {
  await renderBody({
    type: 'paragraph',
    children: [{ type: 'emoticon', code: ':D', url: 'https://forum.ge/biggrin.gif' }],
  });
  await fireEvent(screen.getByLabelText(':D'), 'error', { nativeEvent: { error: 'failed' } });
  expect(screen.getByText(':D')).toBeOnTheScreen();
});

test('an emoticon in larger text is larger and gets a line of that height', async () => {
  const url = 'https://forum.ge/biggrin.gif';
  await renderBody({
    type: 'paragraph',
    children: [
      { type: 'emoticon', code: ':a:', url },
      { type: 'emoticon', code: ':b:', url, scale: 2 },
      { type: 'emoticon', code: ':c:', url, scale: 9 },
    ],
  });
  const width = (code: string) =>
    StyleSheet.flatten<ViewStyle>(screen.getByLabelText(code).props.style)?.width as number;
  expect(width(':b:')).toBe(2 * width(':a:'));
  expect(width(':c:')).toBe(width(':b:'));
  expect(screen.getByLabelText(':b:').parent).toHaveStyle({ fontSize: 32 });
});

test('forum links open in the app', async () => {
  await renderBody(link('https://forum.ge/?showtopic=42&st=30', 'see topic'));
  await fireEvent.press(screen.getByText('see topic'));
  expect(router.push).toHaveBeenCalledWith({
    pathname: '/topic/[id]',
    params: { id: '42', offset: '30' },
  });
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});

test('external links open in the browser', async () => {
  await renderBody(link('https://example.com/a', 'elsewhere'));
  await fireEvent.press(screen.getByText('elsewhere'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/a');
  expect(router.push).not.toHaveBeenCalled();
});

test('nested quotes render every level with their headers', async () => {
  const nest = (depth: number): BlockNode => ({
    type: 'quote',
    author: `author${depth}`,
    date: depth === 1 ? '1 Jan' : null,
    children: depth < 4 ? [paragraph(`text${depth}`), nest(depth + 1)] : [paragraph('deepest')],
  });
  await renderBody(nest(1));
  expect(screen.getByText('author1 · 1 Jan')).toBeOnTheScreen();
  expect(screen.getByText('author4')).toBeOnTheScreen();
  expect(screen.getByText('deepest')).toBeOnTheScreen();
});

test('only tall quotes get a toggle', async () => {
  await renderBody({ type: 'quote', author: null, date: null, children: [paragraph('long')] });
  const layout = (height: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });
  await fireEvent(screen.getByTestId('quote-content'), 'layout', layout(100));
  expect(screen.queryByText('Show more')).toBeNull();
  await fireEvent(screen.getByTestId('quote-content'), 'layout', layout(900));
  await fireEvent.press(screen.getByText('Show more'));
  expect(screen.getByText('Show less')).toBeOnTheScreen();
});

test('spoiler toggles its content', async () => {
  await renderBody({ type: 'spoiler', label: null, children: [paragraph('secret')] });
  expect(screen.queryByText('secret')).toBeNull();
  await fireEvent.press(screen.getByText('Spoiler'));
  expect(screen.getByText('secret')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Spoiler'));
  expect(screen.queryByText('secret')).toBeNull();
});

test('code and notice render their text', async () => {
  await renderBody(
    { type: 'code', text: 'const a = 1;' },
    { type: 'notice', children: [paragraph('moderator note')] },
  );
  expect(screen.getByText('const a = 1;')).toBeOnTheScreen();
  expect(screen.getByText('moderator note')).toBeOnTheScreen();
});

test('an image opens the viewer', async () => {
  await renderBody(image());
  expect(screen.queryByLabelText('Close')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Image'));
  await fireEvent.press(screen.getByLabelText('Close'));
  expect(screen.queryByLabelText('Close')).toBeNull();
});

test('a linked image follows its link', async () => {
  await renderBody(image('https://example.com/full'));
  await fireEvent.press(screen.getByLabelText('Image'));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/full');
});

test('a failed image offers to open it', async () => {
  await renderBody(image());
  await fireEvent(screen.getByTestId('body-image'), 'error', { nativeEvent: { error: 'x' } });
  await fireEvent.press(screen.getByText(/Image failed/));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://img.example/a.jpg');
});
