/**
 * A made-up mailbox for sorting mail (src/mail/sort/), one per mock session: enough of Gmail's search for the piles, and
 * changes that stay until the server stops. Two conversations behave in their own way: Gmail refuses any change of
 * `refused`, and the sender of `stubborn` does not accept an unsubscribe request.
 */
type Address = { name: string; address: string };
type Conversation = {
  conversationId: string;
  from: Address | null;
  subject: string;
  preview: string;
  lastMessageAt: string;
  messageCount: number;
  hasAttachment: boolean;
  labelIds: string[];
  unsubscribe: { way: 'ONE_CLICK' | 'WEB' | 'MAIL'; address: string } | null;
  html: string | null;
  text: string | null;
};
type Mailbox = { conversations: Map<string, Conversation>; labels: { labelId: string; name: string }[] };

const mira = { name: 'Mira Holloway', address: 'mira@example.com' };
const studio = { name: 'Field Studio', address: 'news@fieldstudio.example' };
const library = { name: 'Riverside Library', address: 'desk@library.example' };
const club = { name: 'Night Train Club', address: 'club@nighttrain.example' };
const bank = { name: 'Harbor Bank', address: 'alerts@bank.example' };
const owner = { name: 'Owner', address: 'owner@example.com' };

/**
 * A newsletter as many real ones are built: a fixed 600px table, light cells, a dark banner and a picture from the
 * sender's server. Its script and its handler must never run.
 */
const newsletter = `<html><head><style>.button { background: #0e6b5c; color: #ffffff; }</style></head><body bgcolor="#f4f4f4" onload="document.title='ran'">
<script>parent.document.title = 'ran';</script>
<table role="presentation" width="600" style="width:600px;margin:0 auto;border-collapse:collapse" cellpadding="0" cellspacing="0">
<tr><td style="background:#ffffff;padding:20px;font:13px Arial;color:#555">New prints this month</td><td style="background:#ffffff;padding:20px;font:13px Arial;text-align:right"><a href="https://fieldstudio.example/online" style="color:#555">View online</a></td></tr>
<tr><td colspan="2"><img src="https://pictures.example/header.png" onerror="parent.document.title='ran'" width="600" height="200" alt="A printing press"></td></tr>
<tr><td colspan="2" style="background:#0e1735;padding:40px;font:bold 36px Arial;color:#ffffff;text-align:center">The letterpress workshop opens</td></tr>
<tr><td colspan="2" style="background:#ffffff;padding:30px;font:16px Arial;color:#000">Three restored presses, room for ten people. <a class="button" href="https://fieldstudio.example/book">Book a place</a> <a href="javascript:parent.document.title='ran'">Broken link</a></td></tr>
</table></body></html>`;

const short = (subject: string) => `<h1>${subject}</h1><p>Hello from the made-up mailbox.</p><p><a href="https://example.com/more">Read more</a></p>`;

function mailbox(): Mailbox {
  const newest = Date.now() - 5 * 60000;
  const one = (index: number, conversationId: string, from: Address | null, subject: string, more: Partial<Conversation> = {}): Conversation => ({
    conversationId,
    from,
    subject,
    preview: `${subject}: the first words of the message, so the card has something to show.`,
    lastMessageAt: new Date(newest - index * 5 * 3600000).toISOString(),
    messageCount: 1,
    hasAttachment: false,
    labelIds: ['INBOX', 'UNREAD'],
    unsubscribe: null,
    html: short(subject),
    text: null,
    ...more,
  });
  const read = { labelIds: ['INBOX'] };
  const oneClick = { unsubscribe: { way: 'ONE_CLICK' as const, address: 'https://fieldstudio.example/unsubscribe' }, html: newsletter };
  const all = [
    one(0, 'walk', mira, 'Saturday walk by the lake', { messageCount: 3, hasAttachment: true, labelIds: ['INBOX', 'UNREAD', 'Label_1'] }),
    one(1, 'prints', studio, 'New prints this month', oneClick),
    one(2, 'books', library, 'Two books are due on Friday', { html: null, text: 'Hello,\n\nTwo books are due on Friday.\nRenew them: https://library.example/renew\n\nRiverside Library' }),
    one(4, 'train', club, 'Seats are open for spring', { unsubscribe: { way: 'WEB', address: 'https://nighttrain.example/leave' } }),
    one(5, 'press', studio, 'Meet the people behind the press', oneClick),
    one(6, 'stubborn', { name: 'Bargain Post', address: 'post@bargains.example' }, 'Last chance, again', { unsubscribe: { way: 'ONE_CLICK', address: 'https://bargains.example/stop' } }),
    one(7, 'untitled', null, '', { preview: '' }),
    ...Array.from({ length: 12 }, (_, i) => one(8 + i, `more${i + 1}`, i % 3 === 0 ? studio : library, `Notice number ${i + 1}`)),
    one(23, 'refused', bank, 'Your statement is ready', { hasAttachment: true }),
    one(24, 'recipe', mira, 'The soup recipe', read),
    one(25, 'card', library, 'Your new library card', read),
    one(26, 'map', club, 'Map of the route', read),
  ];
  return {
    conversations: new Map(all.map((c) => [c.conversationId, c])),
    labels: [{ labelId: 'Label_1', name: 'Friends' }, { labelId: 'Label_2', name: 'Paper work' }],
  };
}

const mailboxes = new Map<string, Mailbox>();
function mailboxOf(session: string): Mailbox {
  if (!mailboxes.has(session)) mailboxes.set(session, mailbox());
  return mailboxes.get(session)!;
}

type Search = { search?: string | null; labelIds?: string[] | null };

/** The conversations outside the trash with all of the labels, that fit the terms the app writes; it ignores others. */
function matching({ conversations, labels }: Mailbox, { search, labelIds }: Search): Conversation[] {
  const q = search ?? '';
  const term = (words: string) => new RegExp(`(^|[\\s(])${words}`).test(q);
  const from = /from:"?([^"\s)]+)"?/.exec(q)?.[1];
  const subject = /subject:(\w+)/.exec(q)?.[1]?.toLowerCase();
  const lacking = [...q.matchAll(/-label:"([^"]+)"/g)].map((m) => m[1].toLowerCase());
  const nameOf = (id: string) => labels.find((l) => l.labelId === id)?.name.toLowerCase().replace(/\s+/g, '-') ?? '';
  return [...conversations.values()].filter((c) => {
    const has = (label: string) => c.labelIds.includes(label);
    return (
      !has('TRASH') &&
      (labelIds ?? []).every(has) &&
      (!term('is:unread') || has('UNREAD')) &&
      (!term('is:read') || !has('UNREAD')) &&
      (!term('in:inbox') || has('INBOX')) &&
      (!term('-in:inbox') || !has('INBOX')) &&
      (from === undefined || c.from?.address === from) &&
      (subject === undefined || c.subject.toLowerCase().includes(subject)) &&
      !c.labelIds.some((id) => lacking.includes(nameOf(id)))
    );
  });
}

type Context = { session: string };
type Change = { conversationId: string; addLabelIds: string[]; removeLabelIds: string[]; trash?: boolean | null };

export const mailQueries = {
  mailConversations: (_: unknown, { exclude, first, ...search }: Search & { exclude: string[]; first: number }, { session }: Context) => {
    const left = matching(mailboxOf(session), search).filter((c) => !exclude.includes(c.conversationId));
    return { nodes: left.slice(0, first), hasMore: left.length > first };
  },
  mailConversationEstimate: (_: unknown, search: Search, { session }: Context) => matching(mailboxOf(session), search).length,
  mailConversation: (_: unknown, { conversationId }: { conversationId: string }, { session }: Context) => {
    const found = mailboxOf(session).conversations.get(conversationId);
    if (found === undefined) return null;
    const messages = Array.from({ length: found.messageCount }, (_, i) => ({
      messageId: `${conversationId}-${i}`,
      from: i % 2 === 0 ? found.from : owner,
      to: i % 2 === 0 ? [owner] : found.from === null ? [] : [found.from],
      cc: [],
      sentAt: new Date(Date.parse(found.lastMessageAt) - i * 86400000).toISOString(),
      preview: found.preview,
      html: found.html,
      text: found.text,
      attachments: i === 0 && found.hasAttachment ? [{ attachmentId: 'a1', name: 'map.pdf', mediaType: 'application/pdf', size: 48213 }] : [],
    }));
    return { conversationId, subject: found.subject, messages };
  },
  mailLabels: (_: unknown, _arguments: unknown, { session }: Context) => mailboxOf(session).labels,
  mailLabelCount: (_: unknown, { labelId }: { labelId: string }, { session }: Context) => {
    const labeled = matching(mailboxOf(session), { labelIds: [labelId] });
    return { conversations: labeled.length, unread: labeled.filter((c) => c.labelIds.includes('UNREAD')).length };
  },
};

export const mailMutations = {
  changeMailConversations: (_: unknown, { input }: { input: { changes: Change[] } }, { session }: Context) => {
    const { conversations } = mailboxOf(session);
    const failedConversationIds: string[] = [];
    for (const { conversationId, addLabelIds, removeLabelIds, trash } of input.changes) {
      const found = conversations.get(conversationId);
      if (found === undefined || conversationId === 'refused') {
        failedConversationIds.push(conversationId);
        continue;
      }
      const labels = new Set(found.labelIds);
      if (trash === false) labels.delete('TRASH');
      for (const id of removeLabelIds) labels.delete(id);
      for (const id of addLabelIds) labels.add(id);
      // As Gmail: what is in the trash is in the inbox no more.
      if (trash === true) labels.add('TRASH').delete('INBOX');
      conversations.set(conversationId, { ...found, labelIds: [...labels] });
    }
    return { failedConversationIds, userErrors: [] };
  },
  createMailLabel: (_: unknown, { input: { name } }: { input: { name: string } }, { session }: Context) => {
    const { labels } = mailboxOf(session);
    if (labels.some((l) => l.name === name)) return { label: null, userErrors: [{ path: ['input', 'name'], code: 'TAKEN', message: 'There is a label with that name.' }] };
    const label = { labelId: `Label_${labels.length + 1}`, name };
    labels.push(label);
    return { label, userErrors: [] };
  },
  unsubscribeMailConversation: (_: unknown, { input }: { input: { conversationId: string } }) => ({
    answer: input.conversationId === 'stubborn' ? 'REFUSED' : 'ACCEPTED',
    userErrors: [],
  }),
};
