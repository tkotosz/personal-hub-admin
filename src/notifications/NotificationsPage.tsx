import { useCallback, useEffect, useState } from 'react';
import { adminRoute } from '../search/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { when } from '../ui/format.ts';
import { ErrorNote, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { NotificationSettings } from './NotificationSettings.tsx';
import { deliveryText, listNotifications, STATUS_LABEL, type Notification, type NotificationStatus, type Page } from './api.ts';

const TONE: Record<NotificationStatus, 'ok' | 'warn' | 'bad' | 'plain'> = {
  QUEUED: 'plain',
  HELD: 'warn',
  SENT: 'ok',
  FAILED: 'bad',
  EXPIRED: 'warn',
  NO_DEVICE: 'bad',
  REJECTED: 'bad',
  DUPLICATE: 'plain',
};

/** Notifications: what the services asked to tell the owner, and what became of each. `?settings`: where they reach the owner. */
export function NotificationsPage(props: PageProps) {
  if (props.search.has('settings')) return <NotificationSettings {...props} />;
  return <History {...props} />;
}

function History({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run } = useApi(onSessionExpired);
  const [page, setPage] = useState<Page<Notification> | null>(null);
  const [opened, setOpened] = useState<Notification | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listNotifications(token, null))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listNotifications(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  return (
    <>
      <PageHead title="Notifications" sub="What the services told you, newest first.">
        <button className="btn" disabled={busy} onClick={() => void reload()}>
          Refresh
        </button>
        <button className="btn" onClick={() => navigate('/notifications?settings')}>
          Settings
        </button>
      </PageHead>
      <ErrorNote message={error} />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No notifications yet.</p>}
          {page.nodes.map((n) => (
            <button key={n.id} className="r link" onClick={() => setOpened(n)}>
              <div className="t">
                <b>{n.title}</b>
                <span>
                  {n.source}
                  {n.text !== null && ` · ${n.text}`}
                </span>
              </div>
              <div className="end">
                {n.status !== 'SENT' && <Pill tone={TONE[n.status]}>{STATUS_LABEL[n.status]}</Pill>} {when(n.requestedAt)}
              </div>
            </button>
          ))}
          {page.pageInfo.hasNextPage && (
            <button className="btn more" disabled={busy} onClick={() => void loadMore()}>
              Load more
            </button>
          )}
        </div>
      )}
      {opened !== null && (
        <Sheet title={opened.title} onClose={() => setOpened(null)}>
          {opened.text !== null && <p>{opened.text}</p>}
          <dl className="facts">
            <dt>From</dt>
            <dd>{opened.source}</dd>
            <dt>State</dt>
            <dd>
              <Pill tone={TONE[opened.status]}>{STATUS_LABEL[opened.status]}</Pill>
              {opened.reason !== null && <span className="muted"> {opened.reason}</span>}
            </dd>
            <dt>Asked</dt>
            <dd>{new Date(opened.requestedAt).toLocaleString('en-GB')}</dd>
            {opened.sentAt !== null && (
              <>
                <dt>Sent</dt>
                <dd>{new Date(opened.sentAt).toLocaleString('en-GB')}</dd>
              </>
            )}
            <dt>Deliveries</dt>
            <dd>{opened.deliveries.length === 0 ? 'none' : opened.deliveries.map((d) => <div key={`${d.channel}-${d.at}-${d.device?.id ?? ''}`}>{deliveryText(d)}</div>)}</dd>
          </dl>
          {opened.link !== null && (
            <button
              className="btn primary"
              onClick={() => {
                setOpened(null);
                navigate(adminRoute(opened.link!));
              }}
            >
              Open
            </button>
          )}
        </Sheet>
      )}
    </>
  );
}
