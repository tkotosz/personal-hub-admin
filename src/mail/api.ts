import { graphql, type UserError } from '../api.ts';

/** Whether the hub hears about the owner's new Gmail mail (the mail service), and what it announced last. */
export type MailStatus = {
  problem: string | null;
  problemAt: string | null;
  watchedAt: string | null;
  watchExpiresAt: string | null;
  lastNotificationAt: string | null;
  lastReadAt: string | null;
  gaps: number;
  lastGapAt: string | null;
  recentMessages: MailAnnouncement[];
};

/** A message announced (mail.message.received): its Gmail id and when. */
export type MailAnnouncement = { messageId: string; receivedAt: string; announcedAt: string; gmailUrl: string };

export type MailAddress = { address: string; name: string | null };

/** A message read from Gmail now (mail keeps no copy). */
export type MailMessage = {
  messageId: string;
  from: MailAddress | null;
  to: MailAddress[];
  subject: string;
  receivedAt: string;
  labels: string[];
  attachments: { name: string; mimeType: string; size: number }[];
  text: string;
  gmailUrl: string;
};

const STATUS =
  'problem problemAt watchedAt watchExpiresAt lastNotificationAt lastReadAt gaps lastGapAt ' +
  'recentMessages(first: 20) { messageId receivedAt announcedAt gmailUrl }';
const MESSAGE =
  'messageId from { address name } to { address name } subject receivedAt labels attachments { name mimeType size } text gmailUrl';
const ERRORS = 'userErrors { path code message }';

export async function loadMailStatus(token: string): Promise<MailStatus> {
  return (await graphql<{ mailStatus: MailStatus }>(token, `query MailStatus { mailStatus { ${STATUS} } }`)).mailStatus;
}

/** Starts or renews the watch now (then mail reads the history once). */
export async function renewMailWatch(token: string): Promise<{ status: MailStatus; userErrors: UserError[] }> {
  return (
    await graphql<{ renewMailWatch: { status: MailStatus; userErrors: UserError[] } }>(
      token,
      `mutation RenewMailWatch { renewMailWatch { status { ${STATUS} } ${ERRORS} } }`,
    )
  ).renewMailWatch;
}

/** A message by its Gmail id; null when Gmail no longer has it. */
export async function getMailMessage(token: string, messageId: string): Promise<MailMessage | null> {
  return (
    await graphql<{ mailMessage: MailMessage | null }>(
      token,
      `query MailMessage($messageId: String!) { mailMessage(messageId: $messageId) { ${MESSAGE} } }`,
      { messageId },
    )
  ).mailMessage;
}

/** Writes an attachment to the hub's files (mail/attachments/…); saving it again gives the same file. */
export async function saveMailAttachment(
  token: string,
  messageId: string,
  name: string,
): Promise<{ fileId: string | null; path: string | null; userErrors: UserError[] }> {
  return (
    await graphql<{ saveMailAttachment: { fileId: string | null; path: string | null; userErrors: UserError[] } }>(
      token,
      `mutation SaveMailAttachment($input: SaveMailAttachmentInput!) { saveMailAttachment(input: $input) { fileId path ${ERRORS} } }`,
      { input: { messageId, name } },
    )
  ).saveMailAttachment;
}

/** What the status says in one line: announcing, or what is wrong and what to do. */
export function mailState(status: Pick<MailStatus, 'problem' | 'watchExpiresAt'>, now: Date): { ok: boolean; text: string } {
  switch (status.problem) {
    case null:
      break;
    case 'NOT_GRANTED':
    case 'NOT_CONNECTED':
    case 'CLIENT_MISSING':
      return { ok: false, text: 'No Gmail connection: connect Gmail on the Connections screen and grant it to mail.' };
    case 'FAILING':
      return { ok: false, text: 'The Gmail connection fails: connect it again on the Connections screen.' };
    case 'MISSING_SCOPE':
      return { ok: false, text: 'The Gmail connection lacks a permission: connect it again with both scopes.' };
    case 'NOT_CONFIGURED':
      return { ok: false, text: "Gmail's push is not set up on this server." };
    case 'UNAVAILABLE':
      return { ok: false, text: 'Gmail did not answer; mail tries again in a minute.' };
    default:
      return { ok: false, text: `The last try failed: ${status.problem}.` };
  }
  if (status.watchExpiresAt === null) return { ok: false, text: 'Gmail does not announce new mail yet: no watch.' };
  if (new Date(status.watchExpiresAt) <= now) return { ok: false, text: 'The watch ended: Gmail announces no new mail. Renew it.' };
  return { ok: true, text: 'Gmail announces new mail to the hub.' };
}

/** A size in bytes for people. */
export function size(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} kB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

/** A message's sender and subject, read from Gmail; null when Gmail no longer has it. */
export type MailHeader = { subject: string; from: MailAddress | null } | null;

/** One query reading the sender and subject of each message (aliases m0, m1, …, in the ids' order). */
export function headersQuery(messageIds: string[]): { query: string; variables: Record<string, string> } {
  const variables = Object.fromEntries(messageIds.map((id, i) => [`id${i}`, id]));
  const query = `query MailHeaders(${messageIds.map((_, i) => `$id${i}: String!`).join(', ')}) { ${messageIds
    .map((_, i) => `m${i}: mailMessage(messageId: $id${i}) { subject from { address name } }`)
    .join(' ')} }`;
  return { query, variables };
}

/** The senders and subjects of the messages, by message id. */
export async function readHeaders(token: string, messageIds: string[]): Promise<Map<string, MailHeader>> {
  if (messageIds.length === 0) return new Map();
  const { query, variables } = headersQuery(messageIds);
  const read = await graphql<Record<string, MailHeader>>(token, query, variables);
  return new Map(messageIds.map((id, i) => [id, read[`m${i}`] ?? null]));
}

/** Who sent it, for people: the name, or the address. */
export const person = (address: MailAddress | null): string => (address === null ? 'unknown' : (address.name ?? address.address));
