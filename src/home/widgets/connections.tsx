import { STATUS_LABEL, type CredentialStatus } from '../../connections/api.ts';
import { Pill, Rows } from '../../ui/parts.tsx';
import { defineWidget } from '../widget.ts';

type Credential = { id: string; name: string; status: CredentialStatus; account: string | null; expiresAt: string | null; lastError: string | null };
const SOON_MS = 30 * 86_400_000;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** Failing first, then not connected, then the soonest to expire. */
function attentionOrder(a: Credential, b: Credential): number {
  const rank = (c: Credential) => (c.status === 'FAILING' || c.lastError !== null ? 0 : c.status === 'NOT_CONNECTED' ? 1 : 2);
  const expires = (c: Credential) => (c.expiresAt === null ? Infinity : new Date(c.expiresAt).getTime());
  return rank(a) - rank(b) || expires(a) - expires(b);
}

export const connectionsWidgets = [
  defineWidget<{ connectionsStatus: { credentials: Credential[] } }>({
    id: 'connections.attention',
    service: 'connections',
    title: 'Connections',
    description: 'Accounts failing or expiring soon first',
    shape: 'list',
    query: 'query ConnectionsAttention { connectionsStatus { credentials { id name status account expiresAt lastError } } }',
    draw: ({ connectionsStatus }, _option, now) => (
      <Rows
        empty="No connections yet"
        rows={[...connectionsStatus.credentials]
          .sort(attentionOrder)
          .slice(0, 4)
          .map((c) => {
            const expiring = c.expiresAt !== null && new Date(c.expiresAt).getTime() - now.getTime() < SOON_MS;
            const bad = c.status !== 'CONNECTED' || c.lastError !== null;
            return {
              key: c.id,
              to: `/connections?connection=${c.id}`,
              title: c.name,
              sub: c.lastError ?? (c.expiresAt !== null ? `expires ${shortDate(c.expiresAt)}` : (c.account ?? STATUS_LABEL[c.status])),
              end: <Pill tone={bad ? 'bad' : expiring ? 'warn' : 'ok'}>{bad ? STATUS_LABEL[c.status].toLowerCase() : expiring ? 'expires soon' : 'ok'}</Pill>,
            };
          })}
      />
    ),
    link: () => '/connections',
  }),
];
