import { MEMBER } from '@/lib/testing/forumAccount';
import {
  blankFormPage,
  contactLink,
  CONTACTS_URL,
  contactsPage,
  DELETE_LINK,
  INBOX_URL,
  installMessagesSite,
  MESSAGE_ID,
  messageFormPage,
  messageLink,
  messagePage,
  NEW_LINK,
  redirectTo,
  refusedPage,
  REPLY_MESSAGE_LINK,
  SEND_MESSAGE_URL,
  SENT_URL,
  TO_AUTHOR_LINK,
  UNKNOWN_MEMBER,
} from '@/lib/testing/messagesSite';
import { AUTHOR } from '@/lib/testing/moderationSite';
import type { MessageForm } from '@/models/types';
import { parseMessageForm } from '@/parsers/messages';

import { messageTarget } from '../actionUrl';
import { memberSession } from '../memberSession';
import {
  addContact,
  deleteMessage,
  fetchMessage,
  fetchMessageForm,
  fetchMessageList,
  messageProblem,
  NEW_MESSAGE_LINK,
  sendMessage,
  type MessageDraft,
  type OutgoingMessage,
} from '../messages';
import { browserSession } from '../session';

const HOME = 'https://forum.ge/';
const DRAFT: MessageDraft = { recipient: 'user592', subject: 'სათაური', text: 'გამარჯობა' };
const realFetch = globalThis.fetch;
let site: ReturnType<typeof installMessagesSite>;

const formOf = (page = messageFormPage()) => parseMessageForm(page) as MessageForm;
const outgoing = (draft: Partial<MessageDraft> = {}, form = formOf()): OutgoingMessage => ({
  form,
  draft: { ...DRAFT, ...draft },
});
const MESSAGE = { id: MESSAGE_ID, deleteUrl: DELETE_LINK };

function hold() {
  let release = () => {};
  site.gate = new Promise((resolve) => {
    release = resolve;
  });
  return () => release();
}

beforeEach(async () => {
  await browserSession.clear();
  await memberSession.transition(() => memberSession.set(MEMBER));
  site = installMessagesSite();
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('messageTarget', () => {
  test('knows the forum’s links, in either order', () => {
    expect(NEW_MESSAGE_LINK).toBe(NEW_LINK);
    expect(messageTarget(NEW_LINK)).toMatchObject({ kind: 'new' });
    expect(messageTarget(TO_AUTHOR_LINK)).toMatchObject({ kind: 'to', memberId: AUTHOR.id });
    expect(messageTarget('https://forum.ge/?s=0123abcd&act=Msg&CODE=4&MID=7')).toMatchObject({
      kind: 'to',
      memberId: 7,
    });
    expect(messageTarget(REPLY_MESSAGE_LINK)).toMatchObject({
      kind: 'reply',
      memberId: AUTHOR.id,
      messageId: MESSAGE_ID,
    });
    expect(messageTarget(messageLink(5, 'sent'))).toMatchObject({
      kind: 'read',
      messageId: 5,
      folder: 'sent',
    });
    expect(messageTarget(DELETE_LINK)).toMatchObject({ kind: 'delete', folder: 'in' });
  });

  test.each([
    'https://example.com/?act=Msg&CODE=04',
    'http://forum.ge/?act=Msg&CODE=04',
    'https://forum.ge/?act=Msg&CODE=02&MID=7',
    'https://forum.ge/?act=Msg&CODE=06&MSID=7&VID=in',
    'https://forum.ge/?act=Msg&CODE=07',
    'https://forum.ge/?act=Msg&CODE=delete&VID=in',
    'https://forum.ge/?act=Msg&CODE=05&MSID=7&VID=in&VID=sent',
    'https://forum.ge/?act=Msg&CODE=04&MID=7&MSID=8&fwd=1',
    'https://forum.ge/?act=Msg&CODE=03&MSID=7',
    'https://forum.ge/?act=Post&CODE=04&MID=7',
    '',
  ])('refuses %s', (link) => expect(messageTarget(link)).toBeNull());
});

describe('reading', () => {
  test('requests exactly the page that was asked for', async () => {
    await expect(fetchMessageList('in')).resolves.toMatchObject({ messages: { length: 3 } });
    await fetchMessageList('sent');
    await fetchMessage(messageLink());
    await fetchMessageForm(TO_AUTHOR_LINK);
    site.pages[`${INBOX_URL}&st=50`] = site.pages[INBOX_URL];
    await fetchMessageList('in', 50);
    expect(site.log()).toEqual(
      [INBOX_URL, SENT_URL, messageLink(), TO_AUTHOR_LINK, `${INBOX_URL}&st=50`].map(
        (url) => `GET ${url}`,
      ),
    );
  });

  test('passes on the number of new messages that the page tells', async () => {
    await fetchMessageList('in');
    expect(memberSession.newMessages.get()).toBe(2);
    await fetchMessage(messageLink());
    expect(memberSession.newMessages.get()).toBe(0);
  });

  test('refuses links to anything else without a request', async () => {
    for (const link of [DELETE_LINK, TO_AUTHOR_LINK, 'https://example.com/?act=Msg&CODE=03']) {
      await expect(fetchMessage(link)).rejects.toMatchObject({ kind: 'not_found' });
    }
    for (const link of [DELETE_LINK, messageLink(), 'https://forum.ge/?act=Msg&CODE=02&MID=7']) {
      await expect(fetchMessageForm(link)).rejects.toMatchObject({ kind: 'not_found' });
    }
    expect(site.requests).toEqual([]);
  });

  test('fails with what the forum says', async () => {
    site.pages[messageLink()] = refusedPage('No such message');
    await expect(fetchMessage(messageLink())).rejects.toMatchObject({ message: 'No such message' });
  });

  test('never gives away the address in an error', async () => {
    site.challenge = () => true;
    await expect(fetchMessageList('in')).rejects.toMatchObject({ kind: 'blocked', url: null });
    await expect(fetchMessage(messageLink())).rejects.toMatchObject({ kind: 'blocked', url: null });
    site.challenge = null;
    site.pages[NEW_LINK] = new Error('Network request failed');
    await expect(fetchMessageForm(NEW_LINK)).rejects.toMatchObject({ kind: 'network', url: null });
  });

  test('refuses a form that would do something else', async () => {
    site.pages[NEW_LINK] = blankFormPage().replace("name='CODE' value='04'", "name='CODE' value='06'");
    await expect(fetchMessageForm(NEW_LINK)).rejects.toMatchObject({ kind: 'parse' });
  });
});

describe('sending', () => {
  test('sends the form’s own fields, what was written and a wish for a copy', async () => {
    await expect(
      sendMessage(outgoing({ recipient: ' user592 ', text: 'ერთი & ორი\nსამი' })),
    ).resolves.toEqual({ kind: 'sent' });
    expect(site.sent()).toEqual([
      { url: SEND_MESSAGE_URL, method: 'POST', body: expect.any(String), redirect: 'manual' },
    ]);
    const [fields] = site.fields();
    expect(Object.fromEntries(fields)).toMatchObject({
      act: 'Msg',
      CODE: '04',
      MODE: '01',
      OID: '',
      entered_name: 'user592',
      msg_title: 'სათაური',
      Post: 'ერთი & ორი\r\nსამი',
      add_sent: 'yes',
      add_tracking: '1',
      submit: 'Send Message',
    });
    const names = fields.map(([name]) => name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain('preview');
    expect(names).not.toContain('save');
    expect(site.sent()[0].body).toContain(encodeURIComponent('სათაური'));
  });

  test('needs a recipient, a subject and a text', async () => {
    expect(messageProblem({ ...DRAFT, recipient: ' ' })).toBe('recipientNeeded');
    expect(messageProblem({ ...DRAFT, subject: '' })).toBe('subjectNeeded');
    expect(messageProblem({ ...DRAFT, text: '\n' })).toBe('empty');
    expect(messageProblem(DRAFT)).toBeNull();
    await expect(sendMessage(outgoing({ subject: '' }))).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test.each([
    ['another site', { action: 'https://example.com/?' }],
    ['an unprotected address', { action: 'http://forum.ge/?' }],
    ['another purpose', { fields: [['act', 'Msg'], ['CODE', '06'], ['MODE', '01']] }],
  ])('sends nothing to %s', async (_, change) => {
    const form = { ...formOf(), ...change } as MessageForm;
    await expect(sendMessage(outgoing({}, form))).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test('sends nothing for a guest', async () => {
    await memberSession.transition(() => memberSession.set(null));
    await expect(sendMessage(outgoing())).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test.each([
    ['a redirect back to the messenger', redirectTo(INBOX_URL), { kind: 'sent' }],
    ['a redirect elsewhere', redirectTo(HOME), { kind: 'unsure' }],
    ['a redirect to another site', redirectTo('https://example.com/?act=Msg&CODE=01'), { kind: 'unsure' }],
    ['the forum’s refusal', refusedPage(), { kind: 'refused', message: UNKNOWN_MEMBER }],
    ['the form again', messageFormPage(), { kind: 'refused', message: null }],
    ['some other page', '<html><title>x</title></html>', { kind: 'unsure' }],
    ['a server error', { status: 500, html: '' }, { kind: 'unsure' }],
    ['no answer', new Error('Network request failed'), { kind: 'unsure' }],
  ])('%s', async (_, answer, result) => {
    site.answer = answer;
    await expect(sendMessage(outgoing())).resolves.toEqual(result);
    expect(site.sent()).toHaveLength(1);
  });

  test('a browser check stops it, and is not told the form’s address', async () => {
    site.challenge = () => true;
    await expect(sendMessage(outgoing())).resolves.toEqual({
      kind: 'blocked',
      url: HOME,
      afterVerification: false,
    });
    expect(site.sent()).toHaveLength(1);
  });

  test('is not started twice at once', async () => {
    const release = hold();
    const first = sendMessage(outgoing());
    await expect(sendMessage(outgoing())).resolves.toEqual({ kind: 'failed' });
    release();
    await expect(first).resolves.toEqual({ kind: 'sent' });
    expect(site.sent()).toHaveLength(1);
    await expect(sendMessage(outgoing())).resolves.toEqual({ kind: 'sent' });
  });
});

describe('deleting', () => {
  test('follows the forum’s link once, but not where it redirects', async () => {
    await expect(deleteMessage(MESSAGE)).resolves.toEqual({ kind: 'deleted' });
    expect(site.log()).toEqual([`GET ${DELETE_LINK}`]);
    expect(site.requests[0].redirect).toBe('manual');
  });

  test.each([
    ['the forum’s refusal', refusedPage('No such message'), { kind: 'refused', message: 'No such message' }],
    ['a redirect elsewhere', redirectTo(HOME), { kind: 'failed' }],
    ['another page', messagePage(), { kind: 'failed' }],
    ['no answer', new Error('Network request failed'), { kind: 'failed' }],
  ])('%s', async (_, answer, result) => {
    site.pages[DELETE_LINK] = answer;
    await expect(deleteMessage(MESSAGE)).resolves.toEqual(result);
    expect(site.requests).toHaveLength(1);
  });

  test('a browser check is not told the link, which would delete', async () => {
    site.challenge = () => true;
    await expect(deleteMessage(MESSAGE)).resolves.toMatchObject({ kind: 'blocked', url: HOME });
  });

  test('refuses any other link', async () => {
    const links = [
      null,
      messageLink(),
      DELETE_LINK.replace('forum.ge', 'example.com'),
      DELETE_LINK.replace(String(MESSAGE_ID), '970000009'),
    ];
    for (const deleteUrl of links) {
      await expect(deleteMessage({ ...MESSAGE, deleteUrl })).resolves.toEqual({ kind: 'failed' });
    }
    await memberSession.transition(() => memberSession.set(null));
    await expect(deleteMessage(MESSAGE)).resolves.toEqual({ kind: 'failed' });
    expect(site.requests).toEqual([]);
  });

  test('is not started twice at once', async () => {
    const release = hold();
    const first = deleteMessage(MESSAGE);
    await expect(deleteMessage(MESSAGE)).resolves.toEqual({ kind: 'failed' });
    release();
    await expect(first).resolves.toEqual({ kind: 'deleted' });
    expect(site.deletions()).toHaveLength(1);
  });
});

describe('adding a contact', () => {
  const CONTACT_LINK = contactLink();
  const ADDED = { kind: 'added' };
  const FAILED = { kind: 'failed' };
  const LISTED = 'This member is already in your list';
  const refreshTo = (url: string) =>
    `<html><meta http-equiv='refresh' content='2; url=${url}' /></html>`;

  beforeEach(() => {
    site.answer = redirectTo(CONTACTS_URL);
  });

  test('sends the form as the forum filled it in, once', async () => {
    await expect(addContact(CONTACT_LINK)).resolves.toEqual(ADDED);
    expect(site.log()).toEqual([`GET ${CONTACT_LINK}`, `POST ${SEND_MESSAGE_URL}`]);
    expect(site.sent()[0]).toMatchObject({
      body: `act=Msg&CODE=09&mem_name=${AUTHOR.name}&mem_desc=&allow_msg=yes`,
      redirect: 'manual',
    });
  });

  test('takes the link with a session id', async () => {
    const link = CONTACT_LINK.replace('?', '?s=0123abcd&');
    site.pages[link] = contactsPage();
    await expect(addContact(link)).resolves.toEqual(ADDED);
  });

  test.each([
    CONTACTS_URL,
    `${CONTACTS_URL}&MID=`,
    `${CONTACTS_URL}&MID=x7`,
    `${CONTACT_LINK}&x=1`,
    CONTACT_LINK.replace('CODE=02', 'CODE=03'),
    CONTACT_LINK.replace('act=Msg', 'act=Post'),
    CONTACT_LINK.replace('forum.ge', 'example.com'),
    CONTACT_LINK.replace('https', 'http'),
  ])('refuses %s without a request', async (link) => {
    await expect(addContact(link)).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test('requests nothing for a guest', async () => {
    await memberSession.transition(() => memberSession.set(null));
    await expect(addContact(CONTACT_LINK)).resolves.toEqual(FAILED);
    expect(site.requests).toEqual([]);
  });

  test.each([
    ['does something else', "name='CODE' value='09'", "name='CODE' value='10'"],
    ['belongs elsewhere', "name='act' value='Msg'", "name='act' value='UserCP'"],
    ['names nobody', `value='${AUTHOR.name}'`, "value=' '"],
    ['leads to another site', 'action="https://forum.ge/?"', 'action="https://example.com/?"'],
    ['is missing', "name='mem_name'", "name='x'"],
  ])('sends nothing when the form %s', async (_, from, to) => {
    const page = contactsPage().replace(from, to);
    expect(page).not.toBe(contactsPage());
    site.pages[CONTACT_LINK] = page;
    await expect(addContact(CONTACT_LINK)).resolves.toEqual(FAILED);
    expect(site.log()).toEqual([`GET ${CONTACT_LINK}`]);
  });

  test.each([
    ['the contacts again', contactsPage(), ADDED],
    ['a page that leads to the contacts', refreshTo(CONTACTS_URL), ADDED],
    ['a page that leads elsewhere', refreshTo(INBOX_URL), FAILED],
    ['a redirect elsewhere', redirectTo(HOME), FAILED],
    ['a redirect to another site', redirectTo('https://example.com/?act=Msg&CODE=02'), FAILED],
    ['the forum’s refusal', refusedPage(LISTED), { kind: 'refused', message: LISTED }],
    ['some other page', '<html><title>x</title></html>', FAILED],
    ['no answer', new Error('Network request failed'), FAILED],
  ])('%s', async (_, answer, result) => {
    site.answer = answer;
    await expect(addContact(CONTACT_LINK)).resolves.toEqual(result);
    expect(site.sent()).toHaveLength(1);
  });

  test.each([
    ['refusal', refusedPage(), { kind: 'refused', message: UNKNOWN_MEMBER }],
    ['silence', new Error('Network request failed'), FAILED],
  ])('stops at the forum’s %s to show the form', async (_, answer, result) => {
    site.pages[CONTACT_LINK] = answer;
    await expect(addContact(CONTACT_LINK)).resolves.toEqual(result);
    expect(site.sent()).toEqual([]);
  });

  test.each(['GET', 'POST'])('a browser check of the %s is not told its address', async (method) => {
    site.challenge = (request) => request.method === method;
    await expect(addContact(CONTACT_LINK)).resolves.toEqual({
      kind: 'blocked',
      url: HOME,
      afterVerification: false,
    });
  });
});
