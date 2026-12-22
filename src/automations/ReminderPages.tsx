import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SessionExpired, type UserError } from '../api.ts';
import { contextMemory, memoryPath } from '../brain/memories.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { ageText, repeatText } from './agenda.ts';
import { alertsOf, formOf, toDefinition } from './reminderForm.ts';
import { ReminderSheet } from './ReminderSheet.tsx';
import {
  cancelReminder,
  doneReminder,
  durationSeconds,
  durationText,
  getReminder,
  localTime,
  ownSnooze,
  reminderLink,
  snoozeEnd,
  snoozeReminder,
  updateReminder,
  type Reminder,
  type ReminderPayload,
  type ReminderRoute,
} from './reminders.ts';

/**
 * A reminder's pages (`/automations/reminders/<id>`): the reminder with its buttons, and the two
 * addresses a notification's buttons open, which act at once on opening: `/done?occurrence=` and
 * `/snooze?occurrence=&for=`. The device that shows a notification has no login and calls no API:
 * these pages do the work.
 */
export function ReminderPages(props: PageProps & { route: ReminderRoute }) {
  const { route, search } = props;
  if (route.action === 'done') return <DoneNow key={`${route.id}|${search.get('occurrence')}`} {...props} id={route.id} occurrence={search.get('occurrence')} />;
  if (route.action === 'snooze') {
    return <SnoozeNow key={`${route.id}|${search.get('occurrence')}|${search.get('for')}`} {...props} id={route.id} occurrence={search.get('occurrence')} duration={search.get('for')} />;
  }
  return <ReminderView key={route.id} {...props} id={route.id} />;
}

function Link({ to, navigate, className, children }: { to: string; navigate: (to: string) => void; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={to}
      onClick={(e) => {
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

/** What the service said when it refused, in words, and that nothing was changed. */
function refusal(errors: UserError[]): string {
  const said = errors.map((e) => e.message).join(' ');
  const stale = errors.some((e) => e.path?.includes('occurrence'));
  return stale ? `Nothing was changed. ${said} The reminder may be done already, or a newer occurrence has replaced this one.` : `Nothing was changed. ${said}`;
}

type Outcome = { state: 'working' } | { state: 'ok'; reminder: Reminder } | { state: 'refused'; message: string } | { state: 'failed'; message: string } | { state: 'invalid'; message: string };

/**
 * Runs `act` once when the page opens. React's StrictMode runs an effect twice in development: the
 * mutation must not, so the first run is remembered.
 */
function useOnce(onSessionExpired: () => void, act: (() => Promise<ReminderPayload>) | null, problem: string | null): Outcome {
  const started = useRef(false);
  const [outcome, setOutcome] = useState<Outcome>(problem !== null ? { state: 'invalid', message: problem } : { state: 'working' });
  useEffect(() => {
    if (started.current || act === null) return;
    started.current = true;
    act().then(
      (result) =>
        setOutcome(result.userErrors.length > 0 || result.reminder === null ? { state: 'refused', message: refusal(result.userErrors) } : { state: 'ok', reminder: result.reminder }),
      (e: unknown) => {
        if (e instanceof SessionExpired) onSessionExpired();
        else setOutcome({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
      },
    );
  });
  return outcome;
}

function DoneNow({ token, navigate, onSessionExpired, id, occurrence }: PageProps & { id: string; occurrence: string | null }) {
  const outcome = useOnce(
    onSessionExpired,
    occurrence === null ? null : () => doneReminder(token, id, occurrence, true),
    occurrence === null ? 'This link has no occurrence, so nothing was marked done.' : null,
  );
  return (
    <>
      <PageHead title="Done" />
      <Outcome outcome={outcome} id={id} navigate={navigate}>
        {(reminder) => (
          <p className="ok" role="status">
            Marked done: {reminder.title}.{reminder.status === 'OPEN' && ` Next: ${reminder.date}.`}
          </p>
        )}
      </Outcome>
    </>
  );
}

function SnoozeNow({ token, navigate, onSessionExpired, id, occurrence, duration }: PageProps & { id: string; occurrence: string | null; duration: string | null }) {
  const seconds = durationSeconds(duration);
  const problem =
    occurrence === null
      ? 'This link has no occurrence, so nothing was snoozed.'
      : seconds === null
        ? `"${duration ?? ''}" is not a length of time: use a number and s, m, h or d, for example 15m, 1h or 1d. Nothing was snoozed.`
        : null;
  const until = useRef<Date | null>(null);
  const outcome = useOnce(
    onSessionExpired,
    problem !== null || occurrence === null || seconds === null
      ? null
      : () => {
          until.current = snoozeEnd(seconds);
          return snoozeReminder(token, id, occurrence, until.current, true);
        },
    problem,
  );
  return (
    <>
      <PageHead title="Snooze" />
      <Outcome outcome={outcome} id={id} navigate={navigate} other="Snooze for another time">
        {(reminder) => (
          <p className="ok" role="status">
            Snoozed: {reminder.title}, until {localTime(reminder.snoozedUntil ?? until.current ?? new Date())}.
          </p>
        )}
      </Outcome>
    </>
  );
}

/** What an action page says, with the way to the reminder's own page under it. */
function Outcome({ outcome, id, navigate, other, children }: { outcome: Outcome; id: string; navigate: (to: string) => void; other?: string; children: (reminder: Reminder) => ReactNode }) {
  return (
    <>
      {outcome.state === 'working' && <p className="muted">Working…</p>}
      {outcome.state === 'ok' && children(outcome.reminder)}
      {outcome.state === 'refused' && (
        <p className="error" role="alert">
          {outcome.message}
        </p>
      )}
      {outcome.state === 'failed' && <ErrorNote message={`Could not reach the reminder: ${outcome.message}`} />}
      {outcome.state === 'invalid' && (
        <p className="error" role="alert">
          {outcome.message}
        </p>
      )}
      {outcome.state !== 'working' && (
        <p>
          <Link to={reminderLink(id)} navigate={navigate}>
            {other ?? 'Open the reminder'}
          </Link>
        </p>
      )}
    </>
  );
}

const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'plain'> = { OPEN: 'warn', DONE: 'ok', CANCELLED: 'plain' };
const STATUS_TEXT: Record<string, string> = { OPEN: 'open', DONE: 'done', CANCELLED: 'canceled' };

/** `<input type="datetime-local">` value for a moment, in the owner's time zone. */
function localInput(moment: Date): string {
  const shifted = new Date(moment.getTime() - moment.getTimezoneOffset() * 60000);
  return shifted.toISOString().slice(0, 16);
}

function ReminderView({ token, navigate, onSessionExpired, id }: PageProps & { id: string }) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [reminder, setReminder] = useState<Reminder | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [time, setTime] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => run(async () => setReminder(await getReminder(token, id))), [run, token, id]);
  useEffect(() => void load(), [load]);

  const act = async (action: (r: Reminder) => Promise<ReminderPayload>, said: (r: Reminder) => string) => {
    if (!reminder) return;
    const result = await run(() => action(reminder));
    if (!succeeded(result) || result?.reminder == null) return;
    setReminder(result.reminder);
    setNotice(said(result.reminder));
    setPicking(false);
    setConfirmCancel(false);
    setEditing(false);
  };

  const snooze = ownSnooze(reminder?.definition);
  const snoozeAt = (until: Date) => act((r) => snoozeReminder(token, id, r.occurrence, until), (r) => `Snoozed until ${localTime(r.snoozedUntil ?? until)}.`);
  const open = reminder?.status === 'OPEN';
  const definition = (reminder?.definition ?? {}) as { sticky?: unknown; closesItself?: unknown; until?: unknown; context?: unknown };
  const about = contextMemory(definition.context);
  const repeats = repeatText(definition);

  return (
    <>
      <PageHead title={reminder?.title ?? 'Reminder'} sub={<Link to="/reminders" navigate={navigate}>Reminders</Link>}>
        {open && reminder?.source === 'owner' && (
          <button className="btn" disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </PageHead>
      <ErrorNote message={picking || editing ? null : error} onRetry={reminder === undefined ? () => void load() : undefined} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice}
        </p>
      )}
      {reminder === null && <p className="muted">This reminder does not exist (any more).</p>}
      {reminder != null && (
        <>
          <div className="card">
            <Facts
              facts={[
                ['State', <Pill key="s" tone={TONE[reminder.status] ?? 'plain'}>{STATUS_TEXT[reminder.status] ?? reminder.status.toLowerCase()}</Pill>],
                [open ? 'Next occurrence' : 'Last occurrence', `${reminder.date} (due ${localTime(reminder.dueAt)})`],
                ['Repeats', repeats === null ? null : `${repeats}${typeof definition.until === 'string' ? `, until ${definition.until}` : ''}`],
                ['Age', ageText(definition, reminder.date)],
                ['Snoozed until', reminder.snoozedUntil === null ? null : localTime(reminder.snoozedUntil)],
                ['Next alert', open && reminder.nextAlert !== null ? localTime(reminder.nextAlert) : null],
                ['Alerts', <ul key="steps" style={{ margin: 0, paddingLeft: '1.1em' }}>{alertsOf(definition).map((step, i) => <li key={i}>{step}</li>)}</ul>],
                ['Sticky', definition.sticky === true ? 'Yes: asks again until answered' : null],
                ['Closes', definition.closesItself === true ? 'By itself, when the day is over' : null],
                ['About', reminder.link?.startsWith('/') === true ? <Link key="link" to={reminder.link} navigate={navigate}>{reminder.link}</Link> : reminder.link],
                ['Memory', about === null ? null : <Link key="memory" to={memoryPath(about)} navigate={navigate}>Open what it is about</Link>],
                ['Made by', reminder.source.startsWith('rule:') ? <Link key="rule" to={`/automations?rule=${encodeURIComponent(reminder.source.slice(5))}`} navigate={navigate}>a rule: change it there</Link> : null],
                ['Occurrence', reminder.occurrence],
              ]}
            />
          </div>
          {open ? (
            <div className="opts">
              <button className="btn primary" disabled={busy} onClick={() => void act((r) => doneReminder(token, id, r.occurrence), (r) => `Marked done.${r.status === 'OPEN' ? ` Next: ${r.date}.` : ''}`)}>
                Done
              </button>
              <button className="btn" disabled={busy} onClick={() => void snoozeAt(snoozeEnd(durationSeconds(snooze) ?? 86400))}>
                Snooze {durationText(snooze)}
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  setTime(localInput(snoozeEnd(durationSeconds(snooze) ?? 86400)));
                  setPicking(true);
                }}
              >
                Pick a time
              </button>
              <button className="btn danger" disabled={busy} onClick={() => setConfirmCancel(true)}>
                Cancel
              </button>
            </div>
          ) : (
            <p className="muted">This reminder is {STATUS_TEXT[reminder.status] ?? reminder.status.toLowerCase()}: nothing more to do.</p>
          )}
          {confirmCancel && (
            <div className="confirm" role="alert">
              Cancel this reminder? It will not alert again.
              <button className="btn danger" disabled={busy} onClick={() => void act((r) => cancelReminder(token, id, r.occurrence), () => 'Canceled.')}>
                Cancel the reminder
              </button>
              <button className="btn quiet" onClick={() => setConfirmCancel(false)}>
                Keep
              </button>
            </div>
          )}
          {editing && (
            <ReminderSheet
              title="Edit reminder"
              submit="Save"
              initial={formOf(reminder)}
              definition={reminder.definition}
              busy={busy}
              error={error}
              onClose={() => setEditing(false)}
              onSubmit={(form) => void act((r) => updateReminder(token, id, r.occurrence, toDefinition(form, r)), () => 'Saved.')}
            />
          )}
          {picking && (
            <Sheet title="Snooze until" onClose={() => setPicking(false)}>
              <div className="opts">
                <input type="datetime-local" aria-label="Time" value={time} onChange={(e) => setTime(e.target.value)} />
                <button className="btn primary" disabled={busy || Number.isNaN(new Date(time).getTime())} onClick={() => void snoozeAt(new Date(time))}>
                  Snooze
                </button>
              </div>
              <ErrorNote message={error} />
            </Sheet>
          )}
        </>
      )}
    </>
  );
}
