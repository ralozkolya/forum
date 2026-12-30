import { guestHome, withUserBar } from '@/lib/testing/forumAccount';
import {
  blankFormPage,
  contactsPage,
  DELETE_LINK,
  emptyFolderPage,
  inboxPage,
  MESSAGE_ID,
  messageFormPage,
  messageLink,
  messagePage,
  OTHER_MESSAGE_ID,
  pagedInbox,
  READ_MESSAGE_ID,
  refusedPage,
  REPLY_MESSAGE_LINK,
  replyMessagePage,
  SENT_MESSAGE_ID,
  sentFolderPage,
  UNKNOWN_MEMBER,
} from '@/lib/testing/messagesSite';
import { AUTHOR } from '@/lib/testing/moderationSite';

import { fixture } from '../../../fixtures/load';
import { parseSiteDate } from '../dates';
import { parseNewMessageCount } from '../member';
import { parseContactForm, parseMessage, parseMessageForm, parseMessageList } from '../messages';
import { parseProfile } from '../profile';
import { parseTopic } from '../topic';

describe('the number of new messages', () => {
  const bar = (text: string) => `<a href='https://forum.ge/?act=Msg&amp;CODE=01'>${text}</a>`;

  test('is read from the member bar of any page', () => {
    expect(parseNewMessageCount(inboxPage())).toBe(2);
    expect(parseNewMessageCount(fixture('member/home.html'))).toBe(0);
    expect(parseNewMessageCount(fixture('member/topic-poll.html'))).toBe(0);
    expect(parseNewMessageCount(withUserBar(bar('13 ახალი პირ. გზ.')))).toBe(13);
  });

  test('is unknown on pages for guests and on errors', () => {
    expect(parseNewMessageCount(guestHome())).toBeNull();
    expect(parseNewMessageCount(refusedPage())).toBeNull();
  });

  test('is not taken from what members write', () => {
    expect(parseNewMessageCount(`${guestHome()}${bar('5 new')}`)).toBeNull();
  });
});

describe('a list', () => {
  test('of received messages has what the forum shows of each', () => {
    const { messages, pagination } = parseMessageList(inboxPage(), 'in', 0);
    expect(messages).toEqual([
      {
        id: MESSAGE_ID,
        subject: 'მოკლე სათაური',
        member: AUTHOR,
        date: parseSiteDate('5 Mar 2026, 14:05'),
        unread: true,
        url: messageLink(),
      },
      {
        id: OTHER_MESSAGE_ID,
        subject: 'Re:მოკლე & სხვა',
        member: { id: 9000763, name: 'user763' },
        date: parseSiteDate('4 Mar 2026, 09:30'),
        unread: true,
        url: messageLink(OTHER_MESSAGE_ID),
      },
      {
        id: READ_MESSAGE_ID,
        subject: 'ძველი წერილი',
        member: AUTHOR,
        date: parseSiteDate('28 Feb 2026, 23:59'),
        unread: false,
        url: messageLink(READ_MESSAGE_ID),
      },
    ]);
    expect(messages[0].date).not.toBeNull();
    expect(pagination).toMatchObject({ offset: 0, currentPage: 1, totalPages: 1 });
  });

  test('of sent messages names the recipient, and the subject without the forum’s prefix', () => {
    expect(sentFolderPage()).toContain('Sent:');
    const [message, ...others] = parseMessageList(sentFolderPage(), 'sent', 0).messages;
    expect(message).toMatchObject({
      id: SENT_MESSAGE_ID,
      subject: 'მოკლე სათაური',
      member: AUTHOR,
      url: messageLink(SENT_MESSAGE_ID, 'sent'),
    });
    expect(others.every(({ unread }) => !unread)).toBe(true);
  });

  test('can be empty', () => {
    expect(parseMessageList(emptyFolderPage(), 'in', 0).messages).toEqual([]);
  });

  test('can have pages', () => {
    expect(parseMessageList(pagedInbox(2), 'in', 3).pagination).toEqual({
      offset: 3,
      perPage: 3,
      totalItems: 7,
      currentPage: 2,
      totalPages: 3,
    });
  });

  test('is not read from another page', () => {
    expect(() => parseMessageList(guestHome(), 'in', 0)).toThrow();
    expect(() => parseMessageList(refusedPage('No access'), 'in', 0)).toThrow('No access');
  });
});

describe('a message', () => {
  test('has its text, its author and the forum’s links', () => {
    const message = parseMessage(messagePage(), MESSAGE_ID, 'in');
    expect(message).toMatchObject({
      id: MESSAGE_ID,
      subject: 'მოკლე სათაური',
      date: parseSiteDate('5 Mar 2026, 14:05'),
      author: { ...AUTHOR, group: 'Registered', avatarUrl: null },
      signature: null,
      replyUrl: REPLY_MESSAGE_LINK,
      deleteUrl: DELETE_LINK,
    });
    expect(message.body).toEqual([
      expect.objectContaining({
        type: 'paragraph',
        children: expect.arrayContaining([
          expect.objectContaining({ type: 'text', text: 'მოკლე', marks: { bold: true } }),
        ]),
      }),
    ]);
  });

  test('without links offers nothing to do', () => {
    const page = messagePage().replace(/<a href='[^']*MSID=[^']*'>[^<]*<\/a>/g, '');
    expect(parseMessage(page, MESSAGE_ID, 'in')).toMatchObject({ replyUrl: null, deleteUrl: null });
  });

  test('cannot bring links of its own', () => {
    const own = "<a href='https://forum.ge/?CODE=05&amp;act=Msg&amp;MSID=970000001&amp;VID=sent'>x</a>";
    const page = messagePage().replace('<b>მოკლე</b> ტექსტი', `${own}ტექსტი`);
    expect(page).toContain(own);
    expect(parseMessage(page, MESSAGE_ID, 'in').deleteUrl).toBe(DELETE_LINK);
  });

  test('is not read from another page', () => {
    expect(() => parseMessage(inboxPage(), MESSAGE_ID, 'in')).toThrow();
    expect(() => parseMessage(refusedPage('Not found'), MESSAGE_ID, 'in')).toThrow('Not found');
  });
});

describe('the form', () => {
  test('has the fields, their limits and the forum’s defaults', () => {
    const form = parseMessageForm(messageFormPage());
    expect(form).toMatchObject({
      action: 'https://forum.ge/?',
      submit: ['submit', 'Send Message'],
      recipient: { name: 'entered_name', value: AUTHOR.name, maxLength: null },
      subject: { name: 'msg_title', value: '', maxLength: 40 },
      message: { name: 'Post', value: '', maxLength: null },
      keepCopy: ['add_sent', 'yes'],
    });
    expect(form?.fields).toEqual(
      expect.arrayContaining([
        ['act', 'Msg'],
        ['CODE', '04'],
        ['MODE', '01'],
        ['OID', ''],
        ['add_tracking', '1'],
      ]),
    );
    expect(form?.fields.map(([name]) => name)).not.toContain('add_sent');
    expect(form?.emoticons).toHaveLength(16);
  });

  test('can come without a recipient', () => {
    expect(parseMessageForm(blankFormPage())?.recipient.value).toBe('');
  });

  test('of a reply quotes the message', () => {
    const form = parseMessageForm(replyMessagePage());
    expect(form?.recipient.value).toBe(AUTHOR.name);
    expect(form?.subject.value).toBe('Re:მოკლე სათაური');
    expect(form?.message.value).toMatch(/^\[QUOTE\][\s\S]*\[\/QUOTE\]\n$/);
  });

  // Written after IPB 1.3: the account that the pages were saved with had no contacts.
  test('with a list of contacts sends the typed name instead of a choice', () => {
    const select =
      "<select name='from_contact'><option value='-'>other</option><option value='5' selected>nino</option></select>";
    const page = blankFormPage().replace(/(?=<input[^>]*entered_name)/, select);
    const form = parseMessageForm(page);
    expect(form?.recipient.value).toBe('nino');
    expect(form?.fields).toContainEqual(['from_contact', '-']);
  });

  test('is not found on other pages', () => {
    expect(parseMessageForm(refusedPage(UNKNOWN_MEMBER))).toBeNull();
    expect(parseMessageForm(fixture('member/reply-form.html'))).toBeNull();
  });
});

describe('the form for a contact', () => {
  const fields = [
    ['act', 'Msg'],
    ['CODE', '09'],
    ['mem_name', AUTHOR.name],
    ['mem_desc', ''],
    ['allow_msg', 'yes'],
  ];

  test('has the forum’s own values', () => {
    expect(parseContactForm(contactsPage())).toEqual({ action: 'https://forum.ge/?', fields });
  });

  test('has the choice the forum made, or else the first one', () => {
    const chosen = (page: string) => parseContactForm(page)?.fields.at(-1);
    const unchosen = contactsPage().replace("value='yes' selected", "value='yes'");
    expect(chosen(unchosen)).toEqual(['allow_msg', 'yes']);
    expect(chosen(unchosen.replace("value='no'", "value='no' selected"))).toEqual(['allow_msg', 'no']);
  });

  test('is not found on other pages', () => {
    expect(parseContactForm(messageFormPage())).toBeNull();
    expect(parseContactForm(refusedPage())).toBeNull();
  });
});

describe('links for writing to a member', () => {
  const linkTo = (id: number) => `https://forum.ge/?act=Msg&CODE=04&MID=${id}`;

  test('are on every post of a topic', () => {
    const { posts } = parseTopic(fixture('member/topic-poll.html'), 0);
    expect(posts.map(({ messageUrl }) => messageUrl)).toEqual(
      posts.map(({ author }) => linkTo(author.id!)),
    );
  });

  test('are not taken from the text of a post', () => {
    const own = `<a href='${linkTo(5)}'>x</a>`;
    const page = fixture('member/topic-poll.html')
      .replace(/<a href='[^']*act=Msg&amp;CODE=04[^']*'>/g, '<a>')
      .replace(/<!-- THE POST \d+ -->/g, (start) => `${start}${own}`);
    expect(page).toContain(own);
    for (const { messageUrl } of parseTopic(page, 0).posts) expect(messageUrl).toBeNull();
  });

  test('are on a profile, but only in their own row', () => {
    const page = fixture('profile/member.html');
    expect(parseProfile(page).messageUrl).toMatch(/act=Msg&CODE=4&MID=\d+$/);
    expect(parseProfile(page.replace(/act=Msg&amp;CODE=4/g, 'act=x')).messageUrl).toBeNull();
  });
});
