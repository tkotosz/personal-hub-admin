import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { adminRoute } from '../search/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { NotificationSettings } from './NotificationSettings.tsx';
import {
  clearNotificationHistory,
  deleteNotification,
  deliveryText,
  isWaiting,
  listNotifications,
  STATUS_LABEL,
  type Notification,
  type NotificationStatus,
  type Page,
} from './api.ts';

const TONE: Record<NotificationStatus, 'ok' | 'warn' | 'bad' | 'plain'> = {
  QUEUED: 'plain',
  HELD: 'warn',
  SENT: 'ok',
  FAILED: 'bad',
  EXPIRED: 'warn',
  NO_DEVICE: 'bad',
  REJECTED: 'bad',
  DUPLICATE: 'plain',
  WITHDRAWN: 'plain',
};

/** Notifications: what the services asked to tell the owner, and what became of each. `?settings`: where they reach the owner. */
export function NotificationsPage(props: PageProps) {
  if (props.search.has('settings')) return <NotificationSettings {...props} />;
  return <History {...props} />;
}

function History({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [page, setPage] = useState<Page<Notification> | null>(null);
  const [opened, setOpened] = useState<Notification | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(() => run(async () => setPage(await listNotifications(token, null))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (page === null) return;
      const next = await listNotifications(token, page.pageInfo.endCursor);
      setPage({ ...next, nodes: [...page.nodes, ...next.nodes] });
    });

  const open = (notification: Notification | null) => {
    setOpened(notification);
    setConfirmDelete(false);
  };

  const remove = async (notification: Notification) => {
    const result = await run(() => deleteNotification(token, notification.id));
    if (!succeeded(result)) return;
    setPage((p) => (p === null ? p : { ...p, nodes: p.nodes.filter((n) => n.id !== notification.id), totalCount: p.totalCount - 1 }));
    open(null);
  };

  const clear = async () => {
    const result = await run(() => clearNotificationHistory(token));
    if (!succeeded(result) || result === undefined) return;
    setConfirmClear(false);
    setNotice(`Deleted ${result.removed} ${result.removed === 1 ? 'notification' : 'notifications'}.`);
    await reload();
  };

  return (
    <>
      <PageHead title="Notifications" sub="What the services told you, newest first.">
        <button className="btn" disabled={busy} onClick={() => void reload()}>
          Refresh
        </button>
        <button className="btn" onClick={() => navigate('/notifications?settings')}>
          Settings
        </button>
        {page !== null && page.totalCount > 0 && (
          <button className="btn danger" onClick={() => setConfirmClear(true)}>
            Clear history
          </button>
        )}
      </PageHead>
      {confirmClear && (
        <div className="confirm" role="alert">
          Delete every notification that has gone? Ones still waiting to go stay. This can't be undone.
          <button className="btn danger" disabled={busy} onClick={() => void clear()}>
            Delete them
          </button>
          <button className="btn quiet" onClick={() => setConfirmClear(false)}>
            Keep
          </button>
        </div>
      )}
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      <ErrorNote message={error} />
      {page !== null && (
        <div className="card list">
          {page.nodes.length === 0 && <p className="muted empty">No notifications yet.</p>}
          {page.nodes.map((n) => (
            <button key={n.id} className="r link" onClick={() => open(n)}>
              <div className="t">
                <b>{n.title}</b>
                <span>
                  {n.kind === 'WITHDRAWAL' && `Withdrawn: ${n.group ?? 'a group'} · `}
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
        <Sheet title={opened.title} onClose={() => open(null)}>
          {opened.text !== null && <p>{opened.text}</p>}
          <dl className="facts">
            <dt>From</dt>
            <dd>{opened.source}</dd>
            {opened.kind === 'WITHDRAWAL' && (
              <>
                <dt>Kind</dt>
                <dd>Withdrawal: closes the group's notifications on the devices{opened.group !== null && ` (${opened.group})`}</dd>
              </>
            )}
            <dt>State</dt>
            <dd>
              <Pill tone={TONE[opened.status]}>{STATUS_LABEL[opened.status]}</Pill>
              {opened.reason !== null && <span className="muted"> {opened.reason}</span>}
            </dd>
            {opened.group !== null && (
              <>
                <dt>Group</dt>
                <dd>{opened.group}</dd>
              </>
            )}
            {opened.sticky && (
              <>
                <dt>Sticky</dt>
                <dd>Comes back when dismissed, until answered</dd>
              </>
            )}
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
          <div className="opts">
            {opened.link !== null && (
              <button
                className="btn primary"
                onClick={() => {
                  open(null);
                  navigate(adminRoute(opened.link!));
                }}
              >
                Open
              </button>
            )}
            {!isWaiting(opened.status) && (
              <button className="btn danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </div>
          {isWaiting(opened.status) && <p className="muted">Still waiting to go: it can be deleted once it has gone.</p>}
          {confirmDelete && (
            <div className="confirm" role="alert">
              Delete this notification? This can't be undone.
              <button className="btn danger" disabled={busy} onClick={() => void remove(opened)}>
                Really delete
              </button>
              <button className="btn quiet" onClick={() => setConfirmDelete(false)}>
                Keep
              </button>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
