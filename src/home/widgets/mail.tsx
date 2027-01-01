import { when } from '@tkotosz/adventure-kit/words';
import { MailLeft, countLeft, leftQuery, type LeftAnswer } from '../../mail/sort/MailLeft.tsx';
import { headersQuery, mailState, person, type MailHeader } from '../../mail/api.ts';
import { Rows, Tile } from '../../ui/parts.tsx';
import { defineWidget, type Ask } from '../widget.ts';

type Announced = { messageId: string; receivedAt: string; message?: MailHeader };
type NewMail = { mailStatus: { recentMessages: Announced[] } };

/** The subjects and senders of the announced messages, read from Gmail in one query. */
async function readMessages(data: NewMail, ask: Ask): Promise<NewMail> {
  const messages = data.mailStatus.recentMessages;
  if (messages.length === 0) return data;
  const { query, variables } = headersQuery(messages.map((m) => m.messageId));
  const read = (await ask(query, variables)) as Record<string, MailHeader>;
  return { mailStatus: { recentMessages: messages.map((m, i) => ({ ...m, message: read[`m${i}`] ?? null })) } };
}

export const mailWidgets = [
  defineWidget<LeftAnswer>({
    id: 'mail.sort',
    service: 'mail',
    title: 'nilmail',
    description: 'Mail left to sort in your first pile',
    shape: 'tile',
    query: leftQuery,
    more: countLeft,
    draw: ({ left }) => <MailLeft left={left} />,
    link: () => '/mail/sort',
  }),
  defineWidget<NewMail>({
    id: 'mail.recent',
    service: 'mail',
    title: 'New mail',
    description: 'The last messages Gmail announced to the hub',
    shape: 'list',
    query: 'query NewMail { mailStatus { recentMessages(first: 4) { messageId receivedAt } } }',
    more: readMessages,
    draw: ({ mailStatus }, _option, now) => (
      <Rows
        empty="No mail announced yet"
        rows={mailStatus.recentMessages.map((m) => ({
          key: m.messageId,
          to: m.message === null || m.message === undefined ? undefined : `/mail?message=${m.messageId}`,
          title: m.message === null || m.message === undefined ? 'No longer in Gmail' : person(m.message.from),
          sub: m.message?.subject ?? '',
          end: when(m.receivedAt, now),
        }))}
      />
    ),
    link: () => '/mail',
  }),
  defineWidget<{ mailStatus: { problem: string | null; watchExpiresAt: string | null; gaps: number } }>({
    id: 'mail.status',
    service: 'mail',
    title: 'Mail watch',
    description: 'Whether Gmail announces new mail',
    shape: 'tile',
    query: 'query MailWatch { mailStatus { problem watchExpiresAt gaps } }',
    draw: ({ mailStatus }, _option, now) => {
      const state = mailState(mailStatus, now);
      if (!state.ok) return <Tile small big={<span className="bad">Not watching</span>} sub={state.text} />;
      const until = new Date(mailStatus.watchExpiresAt!).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      return <Tile small big="Watching" sub={`until ${until} · ${mailStatus.gaps === 0 ? 'no gaps' : `${mailStatus.gaps} gaps`}`} />;
    },
    link: () => '/mail',
  }),
];
