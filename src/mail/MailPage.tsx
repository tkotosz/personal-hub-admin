import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import { directoryOf } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, Facts, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  getMailMessage,
  loadMailStatus,
  mailState,
  person,
  readHeaders,
  renewMailWatch,
  saveMailAttachment,
  size,
  type MailHeader,
  type MailMessage,
  type MailStatus,
} from './api.ts';

const at = (iso: string | null) => (iso === null ? null : new Date(iso).toLocaleString('en-GB'));

/**
 * Mail: whether Gmail announces the owner's new mail to the hub (the watch, renewed daily), and the
 * messages announced last, read from Gmail (the hub keeps no copy). `?message=<Gmail id>` opens
 * one: its text, and its attachments to save to the hub's files.
 */
export function MailPage(props: PageProps) {
  const message = props.search.get('message');
  if (message !== null) return <MessageView key={message} {...props} id={message} />;
  return <Mail {...props} />;
}

function Mail({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [status, setStatus] = useState<MailStatus | null>(null);
  const [headers, setHeaders] = useState<Map<string, MailHeader>>(new Map());
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        const loaded = await loadMailStatus(token);
        setStatus(loaded);
        setHeaders(await readHeaders(token, loaded.recentMessages.map((m) => m.messageId)));
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const renew = async () => {
    setNotice(null);
    const renewed = await run(() => renewMailWatch(token));
    if (renewed !== undefined) setStatus(renewed.status);
    if (succeeded(renewed)) setNotice('Watch renewed: Gmail announces new mail for 7 days.');
  };

  const state = status === null ? null : mailState(status, new Date());
  return (
    <>
      <PageHead title="Mail" sub="New mail in Gmail is announced to the hub within seconds, so rules can react to it.">
        <button className="btn" disabled={busy} onClick={() => void renew()}>
          Renew the watch
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={status === null ? () => void reload() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      {status !== null && state !== null && (
        <>
          <div className="card">
            <p>
              <Pill tone={state.ok ? 'ok' : 'bad'}>{state.ok ? 'watching' : 'not watching'}</Pill> {state.text}
            </p>
            <Facts
              facts={[
                ['Watch renewed', at(status.watchedAt) ?? 'never'],
                ['Watch ends', at(status.watchExpiresAt)],
                ['Last announced', at(status.lastNotificationAt) ?? 'never'],
                ['Last read', at(status.lastReadAt)],
                ['Gaps', `${status.gaps}${status.lastGapAt === null ? '' : ` (last ${at(status.lastGapAt)})`}`],
                ['Problem since', at(status.problemAt)],
              ]}
            />
          </div>
          <h2>Announced last</h2>
          <div className="card list" aria-label="Announced messages">
            {status.recentMessages.length === 0 && <p className="muted empty">No message announced in the last 30 days.</p>}
            {status.recentMessages.map((m) => {
              const header = headers.get(m.messageId);
              return (
                <a
                  key={m.messageId}
                  className="r link"
                  href={`/mail?message=${encodeURIComponent(m.messageId)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/mail?message=${encodeURIComponent(m.messageId)}`);
                  }}
                >
                  <div className="t">
                    <b>{header === undefined ? '…' : header === null ? 'No longer in Gmail' : person(header.from)}</b>
                    <span>{header?.subject === '' ? '(no subject)' : (header?.subject ?? '')}</span>
                  </div>
                  <div className="end">{when(m.receivedAt)}</div>
                </a>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function MessageView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [message, setMessage] = useState<MailMessage | null | undefined>(undefined);
  const [saved, setSaved] = useState<Record<string, { fileId: string; path: string }>>({});

  const reload = useCallback(() => run(async () => setMessage(await getMailMessage(token, id))), [run, token, id]);
  useEffect(() => void reload(), [reload]);

  const back = <Back to="/mail" label="Mail" navigate={navigate} />;
  if (message === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void reload()} />}</>;
  if (message === null) return <>{back}<p className="muted">Gmail no longer has this message.</p></>;

  const save = async (name: string) => {
    const result = await run(() => saveMailAttachment(token, message.messageId, name));
    if (succeeded(result) && result?.fileId && result.path) setSaved({ ...saved, [name]: { fileId: result.fileId, path: result.path } });
  };
  const openFile = (file: { fileId: string; path: string }) => {
    navigate(`/browse?path=${encodeURIComponent(directoryOf(file.path))}&file=${encodeURIComponent(file.fileId)}`);
  };

  return (
    <>
      {back}
      <PageHead title={message.subject === '' ? '(no subject)' : message.subject} sub={`${person(message.from)} · ${when(message.receivedAt)}`}>
        <a className="btn" href={message.gmailUrl} target="_blank" rel="noreferrer">
          Open in Gmail ↗
        </a>
      </PageHead>
      <ErrorNote message={error} />
      <div className="card">
        <Facts
          facts={[
            ['From', message.from === null ? null : `${person(message.from)}${message.from.name !== null ? ` <${message.from.address}>` : ''}`],
            ['To', message.to.map(person).join(', ')],
            ['Received', at(message.receivedAt)],
            ['Labels', message.labels.join(', ')],
          ]}
        />
      </div>
      {message.attachments.length > 0 && (
        <>
          <h2>Attachments</h2>
          <div className="card list" aria-label="Attachments">
            {message.attachments.map((a) => (
              <div key={a.name} className="r">
                <div className="t">
                  <b>{a.name}</b>
                  <span>
                    {a.mimeType} · {size(a.size)}
                  </span>
                </div>
                <div className="end">
                  {saved[a.name] === undefined ? (
                    <button className="btn small" disabled={busy} onClick={() => void save(a.name)}>
                      Save to files
                    </button>
                  ) : (
                    <button className="btn small" onClick={() => openFile(saved[a.name])}>
                      Saved: open
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {message.text.trim() !== '' && (
        <div className="card">
          <p className="prose">{message.text}</p>
        </div>
      )}
    </>
  );
}
