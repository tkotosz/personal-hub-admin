import { useCallback, useEffect, useState } from 'react';
import { useApi } from './useApi.ts';
import {
  allowOnThisDevice,
  CHANNELS_LABEL,
  defaultName,
  deliveryText,
  emailProblemText,
  listNotifications,
  loadNotifier,
  pushSupport,
  renameThisDevice,
  sendTestEmail,
  sendTestNotification,
  setNotificationChannels,
  setNotificationEmail,
  STATUS_LABEL,
  thisDevice,
  turnOffOnThisDevice,
  unregisterPushDevice,
  updateNotificationSettings,
  type EmailSettings,
  type Notification,
  type NotificationChannels,
  type NotificationSettings,
  type Page,
  type PushDevice,
} from './notifications.ts';

type Props = { token: string; onSessionExpired: () => void };

const when = (iso: string | null) => (iso === null ? '' : new Date(iso).toLocaleString());

/**
 * Notifications from the notifier: this device (allow, rename, turn off), every device (test,
 * remove), email (the address, whether Gmail is connected, a test email, the channels per service),
 * the quiet hours, and the history of what services sent, with each delivery.
 */
export function NotificationsScreen({ token, onSessionExpired }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [devices, setDevices] = useState<PushDevice[] | null>(null);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [history, setHistory] = useState<Page<Notification> | null>(null);
  const [support, setSupport] = useState(pushSupport);
  const [current, setCurrent] = useState(thisDevice);
  const [name, setName] = useState(() => thisDevice()?.name ?? defaultName());
  const [confirmingRemove, setConfirmingRemove] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState<EmailSettings | null>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        const [notifier, notifications] = await Promise.all([loadNotifier(token), listNotifications(token, null)]);
        setPublicKey(notifier.pushPublicKey);
        setDevices(notifier.pushDevices.nodes);
        setSettings(notifier.notificationSettings);
        setEmail(notifier.notificationSettings);
        setHistory(notifications);
        setSupport(pushSupport());
        setCurrent(thisDevice());
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const loadMore = () =>
    run(async () => {
      if (history === null) return;
      const next = await listNotifications(token, history.pageInfo.endCursor);
      setHistory({ ...next, nodes: [...history.nodes, ...next.nodes] });
    });

  const allow = async () => {
    if (publicKey === null) return;
    const result = await run(() => allowOnThisDevice(token, publicKey, name));
    if (result === 'denied') {
      setSupport(pushSupport());
      setError('Notifications were not allowed. The browser keeps that answer: change it in the site settings.');
    } else if (succeeded(result)) {
      setNotice('This device gets notifications now.');
      await reload();
    }
  };

  const turnOff = async () => {
    const result = await run(() => turnOffOnThisDevice(token));
    if (result === null || succeeded(result)) {
      setNotice('This device gets no more notifications.');
      await reload();
    }
  };

  const rename = async () => {
    const result = await run(() => renameThisDevice(token, name));
    if (result !== null && succeeded(result)) {
      setNotice('Renamed.');
      await reload();
    }
  };

  const test = async (deviceId: string | null) => {
    if (succeeded(await run(() => sendTestNotification(token, deviceId)))) {
      setNotice('Test notification sent: it should arrive within a few seconds.');
      setTimeout(() => void reload(), 4000);
    }
  };

  const remove = async (id: string) => {
    setConfirmingRemove(null);
    if (succeeded(await run(() => unregisterPushDevice(token, id)))) {
      setNotice('The device gets no more notifications.');
      await reload();
    }
  };

  const saveSettings = async (next: NotificationSettings) => {
    const result = await run(() => updateNotificationSettings(token, next));
    if (succeeded(result) && result?.notificationSettings) {
      setSettings(result.notificationSettings);
      setNotice('Quiet hours saved.');
    }
  };

  const registeredHere = current !== null && devices?.some((device) => device.id === current.id) === true;

  return (
    <main className="content">
      <h1>Notifications</h1>
      <p className="muted">Services notify you here: on every device that allowed notifications, outside your quiet hours.</p>

      {notice !== null && <p className="ok" role="status">{notice}</p>}
      {error !== null && <p className="error" role="alert">{error}</p>}

      <section className="card" aria-label="This device">
        <h2>This device</h2>
        {support === 'unsupported' ? (
          <p className="muted">
            This browser can't get push notifications. On a phone, open the app in Chrome and install it (menu → Add to Home
            screen), then allow notifications in the installed app.
          </p>
        ) : support === 'denied' ? (
          <p className="muted">Notifications are blocked for this site. Allow them in the browser's site settings, then come back.</p>
        ) : support === 'granted' && registeredHere ? (
          <>
            <p>
              This device gets notifications as <strong>{current?.name}</strong>.
            </p>
            <label>
              Name <input aria-label="Device name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="actions">
              <button disabled={busy || name.trim() === '' || name === current?.name} onClick={() => void rename()}>Rename</button>
              <button disabled={busy} onClick={() => void test(current?.id ?? null)}>Send a test here</button>
              <button disabled={busy} onClick={() => void turnOff()}>Turn off on this device</button>
            </div>
          </>
        ) : (
          <>
            <p className="muted">This device gets no notifications yet.</p>
            <label>
              Name <input aria-label="Device name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="actions">
              <button className="primary" disabled={busy || publicKey === null || name.trim() === ''} onClick={() => void allow()}>
                Allow notifications on this device
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card" aria-label="Devices">
        <h2>Devices</h2>
        {devices === null ? (
          <p className="muted">Loading…</p>
        ) : devices.length === 0 ? (
          <p className="muted">No device gets notifications yet.</p>
        ) : (
          <ul className="list">
            {devices.map((device) => (
              <li key={device.id}>
                <div className="message">
                  <strong>{device.name}</strong>
                  {device.id === current?.id && <span className="badge active">This device</span>}
                  <span className="muted">
                    since {when(device.registeredAt)}
                    {device.lastSentAt !== null && <> · last sent {when(device.lastSentAt)}</>}
                    {device.lastFailedAt !== null && <> · last failed {when(device.lastFailedAt)}</>}
                  </span>
                </div>
                <div className="actions">
                  <button disabled={busy} onClick={() => void test(device.id)}>Test</button>
                  {confirmingRemove === device.id ? (
                    <>
                      <button className="danger" disabled={busy} onClick={() => void remove(device.id)}>Really remove</button>
                      <button onClick={() => setConfirmingRemove(null)}>Keep</button>
                    </>
                  ) : (
                    <button disabled={busy} onClick={() => setConfirmingRemove(device.id)}>Remove</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {devices !== null && devices.length > 1 && (
          <div className="actions">
            <button disabled={busy} onClick={() => void test(null)}>Send a test to every device</button>
          </div>
        )}
      </section>

      {email !== null && (
        <Email
          settings={email}
          busy={busy}
          onAddress={async (address) => {
            const result = await run(() => setNotificationEmail(token, address));
            if (succeeded(result) && result?.notificationSettings) {
              setEmail(result.notificationSettings);
              setNotice(address === null ? 'Email turned off.' : 'Email address saved.');
            }
          }}
          onTest={async () => {
            if (succeeded(await run(() => sendTestEmail(token)))) {
              setNotice('Test email sent: it arrives in a moment, from and to your address.');
            }
          }}
          onChannels={async (source, channels) => {
            const result = await run(() => setNotificationChannels(token, source, channels));
            if (succeeded(result) && result?.notificationSettings) {
              setEmail(result.notificationSettings);
              setNotice(`Channels for ${source} saved.`);
            }
          }}
        />
      )}

      {settings !== null && <QuietHours settings={settings} busy={busy} onSave={(next) => void saveSettings(next)} />}

      <section aria-label="History">
        <h2>History</h2>
        <div className="actions">
          <button disabled={busy} onClick={() => void reload()}>Refresh</button>
        </div>
        {history === null ? (
          <p className="muted">Loading…</p>
        ) : history.nodes.length === 0 ? (
          <p className="muted">Nothing yet. A test notification shows here too.</p>
        ) : (
          <ul className="list">
            {history.nodes.map((notification) => (
              <li key={notification.id}>
                <div className="message">
                  {notification.link !== null ? <a href={notification.link}>{notification.title}</a> : <strong>{notification.title}</strong>}
                  <span className={`badge notification-${notification.status.toLowerCase()}`}>{STATUS_LABEL[notification.status]}</span>
                  {notification.text !== null && <span>{notification.text}</span>}
                  <span className="muted">
                    from {notification.source} · {when(notification.requestedAt)}
                    {notification.sentAt !== null && <> · sent {when(notification.sentAt)}</>}
                    {notification.urgency === 'HIGH' && <> · urgent</>}
                  </span>
                  {notification.reason !== null && <span className="muted">{notification.reason}</span>}
                  {notification.deliveries.length > 0 && (
                    <span className="muted">
                      {notification.deliveries.map(deliveryText).join(' · ')}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {history !== null && (
          <footer className="muted">
            {history.nodes.length} of {history.totalCount}
            {history.pageInfo.hasNextPage && (
              <button disabled={busy} onClick={() => void loadMore()}>Load more</button>
            )}
          </footer>
        )}
      </section>
    </main>
  );
}

/**
 * Email: the address notifications go to (from and to it, through your Gmail), whether Gmail is
 * connected for the notifier, a test email, and how each service's notifications come.
 */
function Email({
  settings,
  busy,
  onAddress,
  onTest,
  onChannels,
}: {
  settings: EmailSettings;
  busy: boolean;
  onAddress: (address: string | null) => Promise<void>;
  onTest: () => Promise<void>;
  onChannels: (source: string, channels: NotificationChannels | null) => Promise<void>;
}) {
  const [address, setAddress] = useState(settings.emailAddress ?? '');
  const problem = emailProblemText(settings.emailProblem, settings.emailAddress);
  const chosen = new Map(settings.channelOverrides.map((o) => [o.source, o.channels]));
  const senders = [...new Set([...settings.senders, ...chosen.keys()])].filter((s) => s !== 'notifier').sort();

  return (
    <section className="card" aria-label="Email">
      <h2>Email</h2>
      <p className="muted">
        Notifications can also come by email, from your Gmail to your address. A service asks how; by default, by
        push, and by email when no device takes it.
      </p>
      {problem !== null ? <p className="warning">{problem}</p> : <p className="ok">Email goes out through Gmail.</p>}
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          void onAddress(address.trim() === '' ? null : address.trim());
        }}
      >
        <label>
          Address <input type="email" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="you@example.org" />
        </label>
        <button disabled={busy} type="submit">Save</button>
        {settings.emailAddress !== null && (
          <button type="button" disabled={busy || problem !== null} onClick={() => void onTest()}>Send a test email</button>
        )}
      </form>
      {senders.length > 0 && (
        <>
          <h3>By service</h3>
          <ul className="list" aria-label="Channels by service">
            {senders.map((source) => (
              <li key={source}>
                <div className="message">{source}</div>
                <div className="actions">
                  <select
                    aria-label={`Channels for ${source}`}
                    disabled={busy}
                    value={chosen.get(source) ?? ''}
                    onChange={(e) => void onChannels(source, e.target.value === '' ? null : (e.target.value as NotificationChannels))}
                  >
                    <option value="">As the service asks</option>
                    {(Object.keys(CHANNELS_LABEL) as NotificationChannels[]).map((c) => (
                      <option key={c} value={c}>{CHANNELS_LABEL[c]}</option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** The quiet hours: when low and normal notifications wait (urgent ones still come). */
function QuietHours({ settings, busy, onSave }: { settings: NotificationSettings; busy: boolean; onSave: (next: NotificationSettings) => void }) {
  const [on, setOn] = useState(settings.quietHoursStart !== null);
  const [start, setStart] = useState(settings.quietHoursStart ?? '22:00');
  const [end, setEnd] = useState(settings.quietHoursEnd ?? '07:00');
  const [timeZone, setTimeZone] = useState(settings.timeZone);

  return (
    <section className="card" aria-label="Quiet hours">
      <h2>Quiet hours</h2>
      <p className="muted">Notifications asked for in quiet hours wait until they end; urgent ones still come.</p>
      <label>
        <input type="checkbox" checked={on} onChange={(event) => setOn(event.target.checked)} /> Quiet hours
      </label>
      {on && (
        <div className="actions">
          <label>
            From <input type="time" aria-label="Quiet hours from" value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label>
            to <input type="time" aria-label="Quiet hours to" value={end} onChange={(event) => setEnd(event.target.value)} />
          </label>
        </div>
      )}
      <label>
        Time zone <input aria-label="Time zone" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} />
      </label>
      <div className="actions">
        <button
          disabled={busy}
          onClick={() => onSave({ quietHoursStart: on ? start : null, quietHoursEnd: on ? end : null, timeZone })}
        >
          Save
        </button>
      </div>
    </section>
  );
}
