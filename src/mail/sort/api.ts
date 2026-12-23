import { graphql, type UserError } from '../../api.ts';
import type { MailAddress } from '../api.ts';
import { senderSearch } from './pile.ts';
import type { ConversationView, GmailLabel, GmailSearch, MailCard, MailStep, Person } from './types.ts';

/** Sorting mail through the hub's mail service, which reads and changes Gmail; the hub keeps no copy of any mail. */

/** How many conversations one request takes: the service's limit. */
const atOnce = 50;

const person = (from: MailAddress | null): Person =>
  from === null ? { name: 'Unknown sender', address: '' } : { name: from.name || from.address, address: from.address };

type ApiCard = Omit<MailCard, 'from' | 'date'> & { from: MailAddress | null; lastMessageAt: string };

/**
 * A batch of up to `first` conversations that match the search and are not in `exclude`, newest first. It starts from the
 * newest every time, because sorting changes which ones match.
 */
export async function loadCards(
  token: string,
  search: GmailSearch,
  exclude: Iterable<string>,
  first = 15,
): Promise<{ cards: MailCard[]; more: boolean }> {
  const { mailConversations: batch } = await graphql<{ mailConversations: { nodes: ApiCard[]; hasMore: boolean } }>(
    token,
    `query MailToSort($search: String!, $labelIds: [String!]!, $exclude: [String!]!, $first: Int!) {
      mailConversations(search: $search, labelIds: $labelIds, exclude: $exclude, first: $first) {
        nodes { conversationId from { address name } subject lastMessageAt preview messageCount hasAttachment labelIds unsubscribe { way address } }
        hasMore
      }
    }`,
    { search: search.q, labelIds: search.labelIds, exclude: [...exclude], first },
  );
  return {
    cards: batch.nodes.map(({ from, lastMessageAt, ...card }) => ({
      ...card,
      from: person(from),
      subject: card.subject || '(no subject)',
      date: lastMessageAt,
    })),
    more: batch.hasMore,
  };
}

/** The other conversations of the search from the card's sender, newest first; with the card, as many as one change takes. */
export const loadFromSender = async (token: string, search: GmailSearch, card: MailCard): Promise<MailCard[]> =>
  (await loadCards(token, senderSearch(search, card.from.address), [card.conversationId], atOnce - 1)).cards;

export async function readConversation(token: string, conversationId: string): Promise<ConversationView> {
  type Message = {
    messageId: string;
    from: MailAddress | null;
    to: MailAddress[];
    cc: MailAddress[];
    sentAt: string;
    preview: string;
    html: string | null;
    text: string | null;
    attachments: { name: string; size: number }[];
  };
  const { mailConversation: found } = await graphql<{ mailConversation: { subject: string; messages: Message[] } | null }>(
    token,
    `query MailConversation($conversationId: String!) {
      mailConversation(conversationId: $conversationId) {
        subject
        messages { messageId from { address name } to { address name } cc { address name } sentAt preview html text attachments { name size } }
      }
    }`,
    { conversationId },
  );
  if (found === null) throw new Error('That conversation is no longer in Gmail');
  return {
    subject: found.subject || '(no subject)',
    messages: found.messages.map(({ messageId, from, to, cc, sentAt, ...message }) => ({
      ...message,
      id: messageId,
      from: person(from),
      to: to.map(person),
      cc: cc.map(person),
      date: sentAt,
    })),
  };
}

/** A label's own numbers of conversations. */
export interface LabelCounts {
  total: number;
  unread: number;
}

export async function countLabel(token: string, labelId: string): Promise<LabelCounts> {
  const { mailLabelCount: count } = await graphql<{ mailLabelCount: { conversations: number; unread: number } | null }>(
    token,
    'query MailLabelCount($labelId: String!) { mailLabelCount(labelId: $labelId) { conversations unread } }',
    { labelId },
  );
  return { total: count?.conversations ?? 0, unread: count?.unread ?? 0 };
}

export const estimateQuery =
  'query MailEstimate($search: String!, $labelIds: [String!]!) { mailConversationEstimate(search: $search, labelIds: $labelIds) }';

/** Gmail's estimate of how many conversations match the search. */
export const estimate = async (token: string, search: GmailSearch): Promise<number> =>
  (await graphql<{ mailConversationEstimate: number }>(token, estimateQuery, { search: search.q, labelIds: search.labelIds }))
    .mailConversationEstimate;

/** The labels the owner made, by name. */
export const loadLabels = async (token: string): Promise<GmailLabel[]> =>
  (await graphql<{ mailLabels: { labelId: string; name: string }[] }>(token, 'query MailLabels { mailLabels { labelId name } }')).mailLabels.map(
    ({ labelId, name }) => ({ id: labelId, name }),
  );

const errors = 'userErrors { path code message }';
const refused = (userErrors: UserError[]) => new Error(userErrors.map((e) => e.message).join(' '));

export async function createLabel(token: string, name: string): Promise<GmailLabel> {
  const { createMailLabel: made } = await graphql<{ createMailLabel: { label: { labelId: string; name: string } | null; userErrors: UserError[] } }>(
    token,
    `mutation CreateMailLabel($input: CreateMailLabelInput!) { createMailLabel(input: $input) { label { labelId name } ${errors} } }`,
    { input: { name } },
  );
  if (made.label === null) throw refused(made.userErrors);
  return { id: made.label.labelId, name: made.label.name };
}

export type Change = { conversationId: string; addLabelIds: string[]; removeLabelIds: string[]; trash: boolean | null };

/**
 * A conversation's steps, one after the other, as the one change the service takes: it takes a conversation out of the
 * trash first, then changes its labels, then moves it to the trash. Null when nothing changes.
 */
export function changeOf(conversationId: string, steps: MailStep[]): Change | null {
  const add = new Set<string>();
  const remove = new Set<string>();
  let trash: boolean | null = null;
  for (const step of steps) {
    if (step.op !== 'modify') {
      trash = step.op === 'trash';
      continue;
    }
    for (const id of step.remove) {
      add.delete(id);
      remove.add(id);
    }
    for (const id of step.add) {
      remove.delete(id);
      add.add(id);
    }
  }
  return add.size === 0 && remove.size === 0 && trash === null
    ? null
    : { conversationId, addLabelIds: [...add], removeLabelIds: [...remove], trash };
}

/** Applies each conversation's steps, and names those Gmail refused; the others change all the same. */
export async function applyChanges(
  token: string,
  writes: { conversationId: string; steps: MailStep[] }[],
): Promise<{ failed: string[]; error?: unknown }> {
  const changes = writes.map(({ conversationId, steps }) => changeOf(conversationId, steps)).filter((change) => change !== null);
  const failed: string[] = [];
  let error: unknown;
  for (let start = 0; start < changes.length; start += atOnce) {
    const some = changes.slice(start, start + atOnce);
    try {
      const { changeMailConversations: answer } = await graphql<{
        changeMailConversations: { failedConversationIds: string[]; userErrors: UserError[] };
      }>(
        token,
        `mutation ChangeMailConversations($input: ChangeMailConversationsInput!) { changeMailConversations(input: $input) { failedConversationIds ${errors} } }`,
        { input: { changes: some } },
      );
      if (answer.userErrors.length > 0) throw refused(answer.userErrors);
      failed.push(...answer.failedConversationIds);
    } catch (reason) {
      error ??= reason;
      failed.push(...some.map((change) => change.conversationId));
    }
  }
  return error === undefined ? { failed } : { failed, error };
}

/** Asks the sender to stop, from the hub: this page may not call other sites. False when the sender did not accept it. */
export async function unsubscribe(token: string, conversationId: string): Promise<boolean> {
  const { unsubscribeMailConversation: answer } = await graphql<{ unsubscribeMailConversation: { answer: string | null; userErrors: UserError[] } }>(
    token,
    `mutation UnsubscribeMail($input: UnsubscribeMailConversationInput!) { unsubscribeMailConversation(input: $input) { answer ${errors} } }`,
    { input: { conversationId } },
  );
  return answer.answer === 'ACCEPTED';
}

/** A sentence for the owner about a failed request; without an error, Gmail refused the conversation itself. */
export function problemText(error: unknown): string {
  if (error instanceof TypeError) return 'The hub could not be reached. Check your connection.';
  if (error instanceof Error && error.message !== '') return error.message.replace(/[^.!?]$/, '$&.');
  return 'Gmail refused the change. Try again.';
}
