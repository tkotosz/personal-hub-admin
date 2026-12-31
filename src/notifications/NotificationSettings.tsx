import { when } from '@tkotosz/adventure-kit/words';
import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead, Pill } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import {
  allowOnThisDevice,
  CHANNELS_LABEL,
  defaultName,
  emailProblemText,
  loadNotifier,
  pushSupport,
  renameThisDevice,
  sendTestEmail,
  sendTestNotification,
  setNotificationChannels,
  setNotificationEmail,
  thisDevice,
  turnOffOnThisDevice,
  unregisterPushDevice,
  updateNotificationSettings,
  type EmailSettings,
  type NotificationChannels,
  type NotificationSettings as Settings,
  type PushDevice,
} from './api.ts';

/**
 * How notifications reach the owner: this device (allow, rename, turn off), every device (test,
 * remove), email (the address, whether Gmail can send, a test, the channels per service) and the
 * quiet hours.
 */
export function NotificationSettings({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [devices, setDevices] = useState<PushDevice[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [email, setEmail] = useState<EmailSettings | null>(null);
  const [support, setSupport] = useState(pushSupport);
  const [current, setCurrent] = useState(thisDevice);
  const [name, setName] = useState(() => thisDevice()?.name ?? defaultName());
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(
    () =>
      run(async () => {
        const notifier = await loadNotifier(token);
        setPublicKey(notifier.pushPublicKey);
        setDevices(notifier.pushDevices.nodes);
        setSettings(notifier.notificationSettings);
        setEmail(notifier.notificationSettings);
        setSupport(pushSupport());
        setCurrent(thisDevice());
      }),
    [run, token],
  );
  useEffect(() => void reload(), [reload]);

  const done = async (message: string) => {
    setNotice(message);
    await reload();
  };

  const allow = async () => {
    if (publicKey === null) return;
    setNotice(null);
    const result = await run(() => allowOnThisDevice(token, publicKey, name));
    if (result === 'denied') {
      setSupport(pushSupport());
      setError('Notifications were not allowed. The browser keeps that answer: change it in the site settings.');
    } else if (succeeded(result)) await done('This device gets notifications now.');
  };
  const turnOff = async () => {
    const result = await run(() => turnOffOnThisDevice(token));
    if (result === null || succeeded(result)) await done('This device gets no more notifications.');
  };
  const rename = async () => {
    const result = await run(() => renameThisDevice(token, name));
    if (result !== null && succeeded(result)) await done('Renamed.');
  };
  const test = async (deviceId: string | null) => {
    if (succeeded(await run(() => sendTestNotification(token, deviceId)))) setNotice('Test notification sent: it should arrive within a few seconds.');
  };
  const remove = async (id: string) => {
    setConfirmRemove(null);
    if (succeeded(await run(() => unregisterPushDevice(token, id)))) await done('The device gets no more notifications.');
  };

  const registeredHere = current !== null && devices?.some((d) => d.id === current.id) === true;

  return (
    <>
      <Back to="/notifications" label="Notifications" navigate={navigate} />
      <PageHead title="Notification settings" sub="Where notifications reach you: devices that allowed them, and email." />
      <ErrorNote message={error} onRetry={devices === null ? () => void reload() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}

      <h2>This device</h2>
      <div className="card" aria-label="This device">
        {support === 'unsupported' ? (
          <p className="muted">
            This browser can't get push notifications. On a phone, open the app in Chrome and install it (menu → Add to Home screen), then allow notifications in the
            installed app.
          </p>
        ) : support === 'denied' ? (
          <p className="muted">Notifications are blocked for this site. Allow them in the browser's site settings, then come back.</p>
        ) : (
          <div className="form">
            <p>{support === 'granted' && registeredHere ? <>This device gets notifications as <b>{current?.name}</b>.</> : <span className="muted">This device gets no notifications yet.</span>}</p>
            <label>
              Name of this device
              <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="opts">
              {support === 'granted' && registeredHere ? (
                <>
                  <button className="btn" disabled={busy || name.trim() === '' || name === current?.name} onClick={() => void rename()}>
                    Rename
                  </button>
                  <button className="btn" disabled={busy} onClick={() => void test(current?.id ?? null)}>
                    Send a test here
                  </button>
                  <button className="btn" disabled={busy} onClick={() => void turnOff()}>
                    Turn off on this device
                  </button>
                </>
              ) : (
                <button className="btn primary" disabled={busy || publicKey === null || name.trim() === ''} onClick={() => void allow()}>
                  Allow notifications on this device
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <h2>Devices</h2>
      {devices !== null && (
        <div className="card list" aria-label="Devices">
          {devices.length === 0 && <p className="muted empty">No device gets notifications yet.</p>}
          {devices.map((device) => (
            <div key={device.id} className="r">
              <div className="t">
                <b>
                  {device.name} {device.id === current?.id && <Pill tone="ok">this device</Pill>}
                </b>
                <span>
                  since {when(device.registeredAt)}
                  {device.lastSentAt !== null && ` · last sent ${when(device.lastSentAt)}`}
                  {device.lastFailedAt !== null && ` · last failed ${when(device.lastFailedAt)}`}
                </span>
                {confirmRemove === device.id && (
                  <span className="confirm" role="alert">
                    Remove {device.name}? It gets no more notifications.
                    <button className="btn danger small" disabled={busy} onClick={() => void remove(device.id)}>
                      Really remove
                    </button>
                    <button className="btn quiet small" onClick={() => setConfirmRemove(null)}>
                      Keep
                    </button>
                  </span>
                )}
              </div>
              <div className="end">
                <button className="btn small" disabled={busy} onClick={() => void test(device.id)}>
                  Test
                </button>{' '}
                <button className="btn small" disabled={busy} onClick={() => setConfirmRemove(device.id)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
          {devices.length > 1 && (
            <button className="btn more" disabled={busy} onClick={() => void test(null)}>
              Send a test to every device
            </button>
          )}
        </div>
      )}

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
            if (succeeded(await run(() => sendTestEmail(token)))) setNotice('Test email sent: it arrives in a moment, from and to your address.');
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

      {settings !== null && (
        <QuietHours
          settings={settings}
          busy={busy}
          onSave={async (next) => {
            const result = await run(() => updateNotificationSettings(token, next));
            if (succeeded(result) && result?.notificationSettings) {
              setSettings(result.notificationSettings);
              setNotice('Quiet hours saved.');
            }
          }}
        />
      )}
    </>
  );
}

/** Email: the address notifications go to (from and to it, through your Gmail), a test, the channels per service. */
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
    <>
      <h2>Email</h2>
      <div className="card form" aria-label="Email">
        <p className="muted">Notifications can also come by email, from your Gmail to your address. By default a service's notifications come by push, and by email when no device takes them.</p>
        <p>{problem !== null ? <span className="bad">{problem}</span> : <span className="ok">Email goes out through Gmail.</span>}</p>
        <form
          className="opts"
          onSubmit={(e) => {
            e.preventDefault();
            void onAddress(address.trim() === '' ? null : address.trim());
          }}
        >
          <input type="email" aria-label="Email address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="you@example.org" />
          <button className="btn" disabled={busy}>
            Save
          </button>
          {settings.emailAddress !== null && (
            <button type="button" className="btn" disabled={busy || problem !== null} onClick={() => void onTest()}>
              Send a test email
            </button>
          )}
        </form>
        {senders.length > 0 && (
          <>
            <h3>By service</h3>
            <div className="list" aria-label="Channels by service">
              {senders.map((source) => (
                <div key={source} className="r">
                  <div className="t">
                    <b>{source}</b>
                  </div>
                  <div className="end">
                    <select
                      aria-label={`Channels for ${source}`}
                      disabled={busy}
                      value={chosen.get(source) ?? ''}
                      onChange={(e) => void onChannels(source, e.target.value === '' ? null : (e.target.value as NotificationChannels))}
                    >
                      <option value="">As the service asks</option>
                      {(Object.keys(CHANNELS_LABEL) as NotificationChannels[]).map((c) => (
                        <option key={c} value={c}>
                          {CHANNELS_LABEL[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** The quiet hours: when low and normal notifications wait (urgent ones still come). */
function QuietHours({ settings, busy, onSave }: { settings: Settings; busy: boolean; onSave: (next: Settings) => Promise<void> }) {
  const [on, setOn] = useState(settings.quietHoursStart !== null);
  const [start, setStart] = useState(settings.quietHoursStart ?? '22:00');
  const [end, setEnd] = useState(settings.quietHoursEnd ?? '07:00');
  const [timeZone, setTimeZone] = useState(settings.timeZone);

  return (
    <>
      <h2>Quiet hours</h2>
      <form
        className="card form"
        aria-label="Quiet hours"
        onSubmit={(e) => {
          e.preventDefault();
          void onSave({ quietHoursStart: on ? start : null, quietHoursEnd: on ? end : null, timeZone });
        }}
      >
        <p className="muted">Notifications asked for in quiet hours wait until they end; urgent ones still come.</p>
        <label className="check">
          <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> Quiet hours
        </label>
        {on && (
          <div className="two">
            <label>
              From
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label>
              Until
              <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
        )}
        <label>
          Time zone
          <input value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
        </label>
        <button className="btn" disabled={busy}>
          Save
        </button>
      </form>
    </>
  );
}
