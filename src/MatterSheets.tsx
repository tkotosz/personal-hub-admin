import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { uploadFile } from './files.ts';
import { Icon } from './MattersIcons.tsx';
import {
  addFile,
  addLink,
  addNote,
  closeMatter,
  createMatter,
  filePath,
  linkMatters,
  recentMatters,
  snoozeMatter,
  type Frequency,
  type LinkInputKind,
  type Matter,
  type MatterSummary,
  type TimeInput,
  type TimeKind,
  type Weekday,
} from './matters.ts';
import { today } from './matters-format.ts';
import type { UserError } from './api.ts';

/** A sheet coming up from the bottom, over a dimmed screen; a tap outside closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div className="m-scrim" onClick={onClose} />
      <section className="m-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </section>
    </>
  );
}

type Run = <T>(action: () => Promise<T>) => Promise<T | undefined>;
type Succeeded = (result: { userErrors: UserError[] } | undefined) => boolean;
type SheetProps = { token: string; run: Run; succeeded: Succeeded; busy: boolean; onClose: () => void };

const WEEKDAYS: { day: Weekday; label: string }[] = [
  { day: 'MO', label: 'Mon' }, { day: 'TU', label: 'Tue' }, { day: 'WE', label: 'Wed' }, { day: 'TH', label: 'Thu' },
  { day: 'FR', label: 'Fri' }, { day: 'SA', label: 'Sat' }, { day: 'SU', label: 'Sun' },
];

/** New matter: a title and its kind of time (at a time, by a deadline, or none). */
export function NewMatterSheet({ token, run, succeeded, busy, onClose, onCreated, initialTitle = '' }: SheetProps & { onCreated: (matter: Matter) => void; initialTitle?: string }) {
  const [title, setTitle] = useState(initialTitle);
  const [kind, setKind] = useState<TimeKind>('AT');
  const [date, setDate] = useState(today());
  const [time, setTime] = useState('');
  const [minutes, setMinutes] = useState('');
  const [repeat, setRepeat] = useState<'' | Frequency>('');
  const [every, setEvery] = useState('1');
  const [weekdays, setWeekdays] = useState<Weekday[]>([]);
  const [firstYear, setFirstYear] = useState('');
  const [countStyle, setCountStyle] = useState<'AGE' | 'ANNIVERSARY'>('AGE');

  const timeInput = (): TimeInput => {
    if (kind === 'NONE') return { kind };
    if (kind === 'DEADLINE') return { kind, date, time: time === '' ? null : time };
    return {
      kind,
      date,
      time: time === '' ? null : time,
      durationMinutes: minutes === '' ? null : Number(minutes),
      recurrence: repeat === '' ? null : { frequency: repeat, interval: Math.max(1, Number(every) || 1), weekdays: repeat === 'WEEKLY' ? weekdays : [] },
      firstYear: repeat === 'YEARLY' && firstYear !== '' ? Number(firstYear) : null,
      countStyle: repeat === 'YEARLY' && firstYear !== '' ? countStyle : null,
    };
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const result = await run(() => createMatter(token, title, timeInput()));
    if (succeeded(result) && result?.matter) onCreated(result.matter);
  };

  return (
    <Sheet title="New matter" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="m-title">Title</label>
        <input id="m-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Book the bank appointment" autoFocus />
        <label>Time</label>
        <div className="m-seg" role="group" aria-label="Time">
          {(['AT', 'DEADLINE', 'NONE'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'AT' ? 'At a time' : k === 'DEADLINE' ? 'By a deadline' : 'No time'}
            </button>
          ))}
        </div>
        {kind === 'NONE' && <p className="m-note">For collecting and planning: never overdue, never nags.</p>}
        {kind !== 'NONE' && (
          <div className="m-row2">
            <div>
              <label htmlFor="m-date">{kind === 'DEADLINE' ? 'Done by' : 'Day'}</label>
              <input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="m-time">Time (optional)</label>
              <input id="m-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
        )}
        {kind === 'DEADLINE' && (
          <>
            <p className="m-note">Reminders get more frequent as it nears:</p>
            <div className="m-steps"><span>2 weeks</span><span>1 week</span><span>3 days</span><span>every day</span></div>
          </>
        )}
        {kind === 'AT' && (
          <>
            <div className="m-row2">
              <div>
                <label htmlFor="m-minutes">Takes (minutes)</label>
                <input id="m-minutes" type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="optional" />
              </div>
              <div>
                <label htmlFor="m-repeat">Repeats</label>
                <select id="m-repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as '' | Frequency)}>
                  <option value="">Once</option>
                  <option value="DAILY">Every day</option>
                  <option value="WEEKLY">Every week</option>
                  <option value="MONTHLY">Every month</option>
                  <option value="YEARLY">Every year</option>
                </select>
              </div>
            </div>
            {repeat !== '' && (
              <>
                <label htmlFor="m-every">Every</label>
                <input id="m-every" type="number" min={1} value={every} onChange={(e) => setEvery(e.target.value)} />
              </>
            )}
            {repeat === 'WEEKLY' && (
              <div className="m-seg" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', marginTop: 10 }} role="group" aria-label="Weekdays">
                {WEEKDAYS.map(({ day, label }) => (
                  <button key={day} type="button" aria-pressed={weekdays.includes(day)} onClick={() => setWeekdays(weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day])}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {repeat === 'YEARLY' && (
              <div className="m-row2">
                <div>
                  <label htmlFor="m-first">First year (birth, wedding)</label>
                  <input id="m-first" type="number" value={firstYear} onChange={(e) => setFirstYear(e.target.value)} placeholder="optional" />
                </div>
                <div>
                  <label htmlFor="m-count">Counts</label>
                  <select id="m-count" value={countStyle} onChange={(e) => setCountStyle(e.target.value as 'AGE' | 'ANNIVERSARY')}>
                    <option value="AGE">Age (turns 35)</option>
                    <option value="ANNIVERSARY">Anniversary</option>
                  </select>
                </div>
              </div>
            )}
          </>
        )}
        <button className="m-primary" disabled={busy || title.trim() === ''}>Start the matter</button>
      </form>
    </Sheet>
  );
}

/** A note for the matter's timeline (a recurring matter's: its next occurrence). */
export function NoteSheet({ token, run, succeeded, busy, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [text, setText] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => addNote(token, matterId, text)))) onAdded();
  };
  return (
    <Sheet title="Add a note" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="m-note">Note</label>
        <textarea id="m-note" rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} autoFocus />
        <button className="m-primary" disabled={busy || text.trim() === ''}>Add the note</button>
      </form>
    </Sheet>
  );
}

/** A web link with its title. */
export function LinkSheet({ token, run, succeeded, busy, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => addLink(token, matterId, url, title === '' ? null : title)))) onAdded();
  };
  return (
    <Sheet title="Add a link" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="m-url">Address</label>
        <input id="m-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" autoFocus />
        <label htmlFor="m-ltitle">Title</label>
        <input id="m-ltitle" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} placeholder="What it is" />
        <button className="m-primary" disabled={busy || url.trim() === ''}>Add the link</button>
      </form>
    </Sheet>
  );
}

/** Files and screenshots: uploaded to the files service in the matter's folder, then added. */
export function FileSheet({ token, run, succeeded, busy, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      const uploaded = await run(() => uploadFile(token, filePath(matterId, file.name), file, () => undefined));
      if (uploaded === undefined) return setProgress(null);
      const added = await run(() => addFile(token, matterId, { id: uploaded.id, path: uploaded.path, name: uploaded.name, mediaType: uploaded.mediaType, size: uploaded.size }));
      if (!succeeded(added)) return setProgress(null);
    }
    setProgress(null);
    onAdded();
  };
  return (
    <Sheet title="Add files" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="m-files">Files or screenshots</label>
        <input id="m-files" type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        <p className="m-note">Kept in Drive, in the matter's folder.</p>
        {progress !== null && <p className="m-note">{progress}</p>}
        <button className="m-primary" disabled={busy || files.length === 0}>Add {files.length > 1 ? `${files.length} files` : 'the file'}</button>
      </form>
    </Sheet>
  );
}

const LINK_KINDS: { kind: LinkInputKind; label: string }[] = [
  { kind: 'BLOCKS', label: 'It blocks…' },
  { kind: 'BEFORE', label: 'It comes before…' },
  { kind: 'PART_OF', label: 'It is part of…' },
  { kind: 'RELATED', label: 'It is related to…' },
];

/** Link this matter to another: blocks, before, part of, related. */
export function LinkMatterSheet({ token, run, succeeded, busy, onClose, matter, onLinked }: SheetProps & { matter: Matter; onLinked: () => void }) {
  const [kind, setKind] = useState<LinkInputKind>('BLOCKS');
  const [others, setOthers] = useState<MatterSummary[] | null>(null);
  const [other, setOther] = useState<string | null>(null);
  useEffect(() => void run(async () => setOthers((await recentMatters(token)).filter((m) => m.id !== matter.id))), [run, token, matter.id]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (other !== null && succeeded(await run(() => linkMatters(token, matter.id, kind, other)))) onLinked();
  };
  return (
    <Sheet title="Link a matter" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label htmlFor="m-lkind">How</label>
        <select id="m-lkind" value={kind} onChange={(e) => setKind(e.target.value as LinkInputKind)}>
          {LINK_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
        </select>
        <label>Which matter</label>
        <div className="m-pick">
          {others === null ? <p className="m-note">Loading…</p> : others.length === 0 ? <p className="m-note">No other open matter.</p> : others.map((m) => (
            <button key={m.id} type="button" aria-pressed={other === m.id} onClick={() => setOther(m.id)}>
              <Icon name="folder" />
              <b>{m.title}</b>
            </button>
          ))}
        </div>
        <button className="m-primary" disabled={busy || other === null}>Link them</button>
      </form>
    </Sheet>
  );
}

/** Close with one outcome line: what came of it, to find again later. */
export function CloseSheet({ token, run, succeeded, busy, onClose, matter, onClosed }: SheetProps & { matter: Matter; onClosed: () => void }) {
  const [outcome, setOutcome] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => closeMatter(token, matter.id, outcome)))) onClosed();
  };
  return (
    <Sheet title="Close the matter" onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <p className="m-note">{matter.title}</p>
        <label htmlFor="m-outcome">What came of it (one line)</label>
        <input id="m-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={500} placeholder="Booked for Dec 22, 10:00, reference 4471" autoFocus />
        <p className="m-note">The outcome line is what search finds later.</p>
        <button className="m-primary" disabled={busy}>Close it</button>
      </form>
    </Sheet>
  );
}

/** No reminders before a day ("quiet until 17 Jan"), or remind again. */
export function SnoozeSheet({ token, run, succeeded, busy, onClose, matter, onSnoozed }: SheetProps & { matter: Matter; onSnoozed: () => void }) {
  const [until, setUntil] = useState(matter.snoozedUntil ?? today());
  const save = async (value: string | null) => {
    if (succeeded(await run(() => snoozeMatter(token, matter.id, value)))) onSnoozed();
  };
  return (
    <Sheet title="Quiet until" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(until); }}>
        <label htmlFor="m-until">No reminders before</label>
        <input id="m-until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        <button className="m-primary" disabled={busy}>Keep it quiet</button>
        {matter.snoozedUntil !== null && <button type="button" className="m-act" style={{ marginTop: 10 }} disabled={busy} onClick={() => void save(null)}>Remind me again</button>}
      </form>
    </Sheet>
  );
}
