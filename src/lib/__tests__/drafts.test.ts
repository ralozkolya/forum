import { QueryClient } from '@tanstack/react-query';

import {
  messageTarget,
  postingTarget,
  type MessageTarget,
  type PostingTarget,
} from '@/api/actionUrl';
import { memberSession } from '@/api/memberSession';
import { installForumAccount, MEMBER } from '@/lib/testing/forumAccount';
import { NEW_LINK, REPLY_MESSAGE_LINK, TO_AUTHOR_LINK } from '@/lib/testing/messagesSite';
import { EDIT_LINK, NEW_TOPIC_LINK, QUOTE_LINK, REPLY_LINK } from '@/lib/testing/postingSite';

import { signOutAndReload } from '../auth';
import { draftKey, getDraft, keepDraft, messageDraftKey } from '../drafts';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('every member has a text of their own for every topic, quote, change and forum', () => {
  const quoteOfOwn = EDIT_LINK.replace('CODE=08', 'CODE=06').replace(/&st=.*/, '');
  const otherEdit = EDIT_LINK.replace(/&p=\d+/, '&p=5');
  const links = [REPLY_LINK, QUOTE_LINK, NEW_TOPIC_LINK, EDIT_LINK, quoteOfOwn, otherEdit];
  const targets = links.map(postingTarget) as PostingTarget[];
  const keys = [1, 2].flatMap((member) => targets.map((target) => draftKey(member, target)));
  expect(new Set(keys).size).toBe(12);
});

test('and for every message', () => {
  const links = [NEW_LINK, TO_AUTHOR_LINK, REPLY_MESSAGE_LINK];
  const targets = links.map(messageTarget) as MessageTarget[];
  const keys = [1, 2].flatMap((member) => targets.map((target) => messageDraftKey(member, target)));
  expect(new Set(keys).size).toBe(6);
});

test('signing out deletes unsent texts', async () => {
  await memberSession.transition(() => memberSession.set(MEMBER));
  const site = installForumAccount('password', { signedIn: true });
  keepDraft('key', { title: '', description: '', quote: null, text: 'ტექსტი' });
  site.logoutWorks = false;
  site.cookiesClear = false;
  await signOutAndReload(new QueryClient());
  expect(getDraft('key')).not.toBeNull();
  site.logoutWorks = true;
  await signOutAndReload(new QueryClient());
  expect(getDraft('key')).toBeNull();
});
