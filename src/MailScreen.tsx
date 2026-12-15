import { useCallback, useEffect, useState } from 'react';
import { useApi } from './useApi.ts';
import {
  getMailMessage,
  loadMailStatus,
  mailState,
  renewMailWatch,
  saveMailAttachment,
  size,
  type MailMessage,
  type MailStatus,
} from './mail.ts';

type Props = { token: string; onSessionExpired: () => void };

const when = (iso: string | null, none = 'never') => (iso === null ? none : new Date(iso).toLocaleString());
const person = (a: { address: string; name: string | null } | null) => (a === null ? 'unknown' : a.name ?? a.address);

/**
 * The owner's Gmail as the hub sees it (the mail service): whether Gmail announces new mail (the
 * watch, renewed daily; "Renew now" does it at once), what went wrong last, and the messages
 * announced last. A message opens with its sender, subject, labels and attachments, read from
 * Gmail; an attachment can be saved to the hub's files.
 */
export function MailScreen({ token, onSessionExpired }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [opened, setOpened] = useState<MailMessage | null | 'gone'>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(() => run(async () => setStatus(await loadMailStatus(token))), [run, token]);
  useEffect(() => void reload(), [reload]);

  const onRenew = async () => {
    setNotice(null);
    const renewed = await run(() => renewMailWatch(token));
    if (renewed !== undefined) setStatus(renewed.status);
    if (succeeded(renewed)) setNotice('Watch renewed: Gmail announces new mail for 7 days.');
  };

  const open = (messageId: string) =>
    run(async () => {
      setNotice(null);
      setOpened((await getMailMessage(token, messageId)) ?? 'gone');
    });

  const onSave = async (message: MailMessage, name: string) => {
    setNotice(null);
    const saved = await run(() => saveMailAttachment(token, message.messageId, name));
    if (succeeded(saved) && saved !== undefined) setNotice(`Saved to ${saved.path ?? 'files'}.`);
  };

  const state = status === null ? null : mailState(status, new Date());

  return (
    <main className="content">
      <h1>Mail</h1>
      <p className="muted">New mail in Gmail is announced to the hub within seconds, so rules can react to it.</p>

      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}

      {status === null || state === null ? (
        <p className="muted">Loading…</p>
      ) : (
        <>
          <section className="card" aria-label="Status">
            <p className={state.ok ? 'ok' : 'warning'}>{state.text}</p>
            <dl className="facts">
              <dt>Watch renewed</dt>
              <dd>{when(status.watchedAt)}</dd>
              <dt>Watch ends</dt>
              <dd>{when(status.watchExpiresAt)}</dd>
              <dt>Last announcement</dt>
              <dd>{when(status.lastNotificationAt)}</dd>
              <dt>Last read</dt>
              <dd>{when(status.lastReadAt)}</dd>
              <dt>Gaps</dt>
              <dd>
                {status.gaps}
                {status.lastGapAt !== null && <> (last {when(status.lastGapAt)})</>}
              </dd>
              {status.problemAt !== null && (
                <>
                  <dt>Problem since</dt>
                  <dd>{when(status.problemAt)}</dd>
                </>
              )}
            </dl>
            <div className="actions">
              <button disabled={busy} onClick={() => void onRenew()}>Renew now</button>
            </div>
          </section>

          {opened !== null && (
            <section className="card opened" aria-label="Opened message">
              {opened === 'gone' ? (
                <p className="muted">Gmail no longer has this message.</p>
              ) : (
                <>
                  <h2>{opened.subject === '' ? '(no subject)' : opened.subject}</h2>
                  <dl className="facts">
                    <dt>From</dt>
                    <dd>{person(opened.from)}{opened.from?.name != null && <span className="muted"> {opened.from.address}</span>}</dd>
                    <dt>Received</dt>
                    <dd>{when(opened.receivedAt)}</dd>
                    <dt>Labels</dt>
                    <dd>{opened.labels.join(', ')}</dd>
                  </dl>
                  {opened.attachments.length > 0 && (
                    <ul className="list" aria-label="Attachments">
                      {opened.attachments.map((a) => (
                        <li key={a.name}>
                          <div className="message">
                            {a.name} <span className="muted">{size(a.size)}</span>
                          </div>
                          <div className="actions">
                            <button disabled={busy} onClick={() => void onSave(opened, a.name)}>Save to files</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="actions">
                    <a href={opened.gmailUrl} target="_blank" rel="noreferrer">Open in Gmail</a>
                    <button onClick={() => setOpened(null)}>Close</button>
                  </div>
                </>
              )}
            </section>
          )}

          <h2>Announced last</h2>
          {status.recentMessages.length === 0 ? (
            <p className="muted">No message announced in the last 30 days.</p>
          ) : (
            <ul className="list" aria-label="Announced messages">
              {status.recentMessages.map((m) => (
                <li key={m.messageId}>
                  <div className="message">
                    Received {when(m.receivedAt)} <span className="muted">announced {when(m.announcedAt)}</span>
                  </div>
                  <div className="actions">
                    <button disabled={busy} onClick={() => void open(m.messageId)}>Open</button>
                    <a href={m.gmailUrl} target="_blank" rel="noreferrer">Gmail</a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  );
}
