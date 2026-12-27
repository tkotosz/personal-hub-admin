import { graphql, type UserError } from '../api.ts';

/** A public link to one file, from the shares service. `asPage`: it opens the HTML file instead of downloading it. */
export type Share = {
  id: string;
  url: string;
  fileName: string;
  asPage: boolean;
  file: { id: string; path: string };
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  views: number;
  lastViewedAt: string | null;
  active: boolean;
};

export type SharePage = {
  nodes: Share[];
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  totalCount: number;
};

type SharePayload = { share: Share | null; userErrors: UserError[] };

/** How long a new link works: the choices the screens offer. `null`: never expires. */
export const EXPIRY_CHOICES: { label: string; days: number | null }[] = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: 'Never', days: null },
];

const FIELDS = 'id url fileName asPage file { id path } createdBy createdAt expiresAt revokedAt views lastViewedAt active';
const PAYLOAD = `share { ${FIELDS} } userErrors { path code message }`;

/** Newest first: every link (active, expired and revoked), or only those that work now. */
export async function listShares(token: string, after: string | null, activeOnly = false): Promise<SharePage> {
  const data = await graphql<{ shares: SharePage }>(
    token,
    `query Shares($after: String, $activeOnly: Boolean) { shares(first: 50, after: $after, activeOnly: $activeOnly) { nodes { ${FIELDS} } pageInfo { hasNextPage endCursor } totalCount } }`,
    { after, activeOnly },
  );
  return data.shares;
}

export async function createShare(token: string, fileId: string, expiresInDays: number | null, asPage = false): Promise<SharePayload> {
  const data = await graphql<{ createShare: SharePayload }>(
    token,
    `mutation CreateShare($fileId: ID!, $expiresInDays: Int, $asPage: Boolean) { createShare(input: { fileId: $fileId, expiresInDays: $expiresInDays, asPage: $asPage }) { ${PAYLOAD} } }`,
    { fileId, expiresInDays, asPage },
  );
  return data.createShare;
}

export async function revokeShare(token: string, id: string): Promise<SharePayload> {
  const data = await graphql<{ revokeShare: SharePayload }>(
    token,
    `mutation RevokeShare($id: ID!) { revokeShare(id: $id) { ${PAYLOAD} } }`,
    { id },
  );
  return data.revokeShare;
}

/** Only an HTML file can open as a page: the shares service refuses every other one. */
export const canBePage = (mediaType: string): boolean => mediaType.split(';', 1)[0].trim().toLowerCase() === 'text/html';

/** Active, Expired or Revoked. */
export function shareState(share: Share): 'active' | 'expired' | 'revoked' {
  if (share.revokedAt !== null) return 'revoked';
  return share.active ? 'active' : 'expired';
}
