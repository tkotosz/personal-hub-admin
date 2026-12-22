import { useEffect, useState, type FormEvent } from 'react';
import { nameOf, uploadFile } from '../files/api.ts';
import {
  addFile,
  addLink,
  addNote,
  closeMatter,
  createMatter,
  filePath,
  linkMatters,
  matterTags,
  recentMatters,
  snoozeMatter,
  updateMatter,
  type Frequency,
  type LinkInputKind,
  type Matter,
  type MatterSummary,
  type TimeInput,
  type TimeKind,
  type Weekday,
} from './api.ts';
import { suggestTags, today, when, withTag } from './format.ts';
import { Chips, ErrorNote, Sheet } from '../ui/parts.tsx';
import type { UserError } from '../api.ts';

type Run = <T>(action: () => Promise<T>) => Promise<T | undefined>;
type Succeeded = (result: { userErrors: UserError[] } | undefined) => boolean;
type SheetProps = { token: string; run: Run; succeeded: Succeeded; busy: boolean; error: string | null; onClose: () => void };

const WEEKDAYS: { day: Weekday; label: string }[] = [
  { day: 'MO', label: 'Mon' },
  { day: 'TU', label: 'Tue' },
  { day: 'WE', label: 'Wed' },
  { day: 'TH', label: 'Thu' },
  { day: 'FR', label: 'Fri' },
  { day: 'SA', label: 'Sat' },
  { day: 'SU', label: 'Sun' },
];

const TIME_KINDS: { value: TimeKind; label: string }[] = [
  { value: 'AT', label: 'At a time' },
  { value: 'DEADLINE', label: 'By a deadline' },
  { value: 'NONE', label: 'No time' },
];

/** The tags in use (their names), loaded once for suggestions. */
function useKnownTags(token: string, run: Run): string[] {
  const [known, setKnown] = useState<string[]>([]);
  useEffect(() => {
    void run(async () => setKnown((await matterTags(token)).map((t) => t.name)));
  }, [run, token]);
  return known;
}

/**
 * Tags: chips to take one off, a field to add one (Enter, a comma, or leaving the field), and
 * tags in use to tap, those starting with what is typed first.
 */
export function TagsField({ tags, onChange, known, label }: { tags: string[]; onChange: (tags: string[]) => void; known: string[]; label: string }) {
  const [typed, setTyped] = useState('');
  const add = (text: string) => {
    onChange(withTag(tags, text, known));
    setTyped('');
  };
  const offered = suggestTags(known, tags, typed);
  return (
    <div className="field">
      <label htmlFor="matter-tags">{label}</label>
      {tags.length > 0 && (
        <div className="chips wrap">
          {tags.map((tag) => (
            <button type="button" key={tag} className="on" onClick={() => onChange(tags.filter((t) => t !== tag))} aria-label={`Take off the tag ${tag}`}>
              #{tag} ×
            </button>
          ))}
        </div>
      )}
      <input
        id="matter-tags"
        value={typed}
        onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value.slice(0, -1)) : setTyped(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          add(typed);
        }}
        onBlur={() => typed.trim() !== '' && add(typed)}
        maxLength={40}
        placeholder="contract, car, bank…"
      />
      {offered.length > 0 && (
        <div className="chips wrap">
          {offered.map((tag) => (
            // pointerdown kept from the field, so tapping a tag does not first add what is typed
            <button type="button" key={tag} onPointerDown={(e) => e.preventDefault()} onClick={() => add(tag)}>
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A matter's tags, to find it again by (papers such as contracts, a car, a bank). */
export function TagsSheet({ token, run, succeeded, busy, error, onClose, matter, onSaved }: SheetProps & { matter: Matter; onSaved: () => void }) {
  const [tags, setTags] = useState(matter.tags);
  const known = useKnownTags(token, run);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => updateMatter(token, matter.id, { tags })))) onSaved();
  };
  return (
    <Sheet title="Tags" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <TagsField label="Tags" tags={tags} onChange={setTags} known={known} />
        <p className="muted">Search finds it again by a tag, open or closed. Case and accents do not matter.</p>
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy}>
          Save the tags
        </button>
      </form>
    </Sheet>
  );
}

/** New matter: a title, its kind of time (at a time, by a deadline, or none) and its tags. */
export function NewMatterSheet({ token, run, succeeded, busy, error, onClose, onCreated, initialTitle = '' }: SheetProps & { onCreated: (matter: Matter) => void; initialTitle?: string }) {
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
  const [tags, setTags] = useState<string[]>([]);
  const known = useKnownTags(token, run);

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
    const result = await run(() => createMatter(token, title, timeInput(), tags));
    if (succeeded(result) && result?.matter) onCreated(result.matter);
  };

  return (
    <Sheet title="New matter" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Book the bank appointment" autoFocus />
        </label>
        <div className="field">
          <label>Time</label>
          <Chips<TimeKind> label="Time" value={kind} choices={TIME_KINDS} onChange={setKind} />
          {kind === 'NONE' && <p className="muted">For collecting and planning: never overdue, never nags.</p>}
          {kind === 'DEADLINE' && <p className="muted">Reminders get more frequent as it nears: 2 weeks, 1 week, 3 days before, then every day.</p>}
        </div>
        {kind !== 'NONE' && (
          <div className="two">
            <label>
              {kind === 'DEADLINE' ? 'Done by' : 'Day'}
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label>
              Time (optional)
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
        )}
        {kind === 'AT' && (
          <>
            <div className="two">
              <label>
                Takes (minutes)
                <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="optional" />
              </label>
              <label>
                Repeats
                <select value={repeat} onChange={(e) => setRepeat(e.target.value as '' | Frequency)}>
                  <option value="">Once</option>
                  <option value="DAILY">Every day</option>
                  <option value="WEEKLY">Every week</option>
                  <option value="MONTHLY">Every month</option>
                  <option value="YEARLY">Every year</option>
                </select>
              </label>
            </div>
            {repeat !== '' && (
              <label>
                Every
                <input type="number" min={1} value={every} onChange={(e) => setEvery(e.target.value)} />
              </label>
            )}
            {repeat === 'WEEKLY' && (
              <div className="chips wrap" role="group" aria-label="Weekdays">
                {WEEKDAYS.map(({ day, label }) => (
                  <button
                    key={day}
                    type="button"
                    className={weekdays.includes(day) ? 'on' : ''}
                    aria-pressed={weekdays.includes(day)}
                    onClick={() => setWeekdays(weekdays.includes(day) ? weekdays.filter((d) => d !== day) : [...weekdays, day])}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            {repeat === 'YEARLY' && (
              <div className="two">
                <label>
                  First year (birth, wedding)
                  <input type="number" value={firstYear} onChange={(e) => setFirstYear(e.target.value)} placeholder="optional" />
                </label>
                <label>
                  Counts
                  <select value={countStyle} onChange={(e) => setCountStyle(e.target.value as 'AGE' | 'ANNIVERSARY')}>
                    <option value="AGE">Age (turns 35)</option>
                    <option value="ANNIVERSARY">Anniversary</option>
                  </select>
                </label>
              </div>
            )}
          </>
        )}
        <TagsField label="Tags (optional)" tags={tags} onChange={setTags} known={known} />
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy || title.trim() === ''}>
          Start the matter
        </button>
      </form>
    </Sheet>
  );
}

/** A note for the matter's timeline (on a recurring matter too: the matter itself, not one occurrence). */
export function NoteSheet({ token, run, succeeded, busy, error, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [text, setText] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => addNote(token, matterId, text)))) onAdded();
  };
  return (
    <Sheet title="Add a note" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Note
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} autoFocus />
        </label>
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy || text.trim() === ''}>
          Add the note
        </button>
      </form>
    </Sheet>
  );
}

/** A web link with its title. */
export function LinkSheet({ token, run, succeeded, busy, error, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => addLink(token, matterId, url, title === '' ? null : title)))) onAdded();
  };
  return (
    <Sheet title="Add a link" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Address
          <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" autoFocus />
        </label>
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} placeholder="What it is" />
        </label>
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy || url.trim() === ''}>
          Add the link
        </button>
      </form>
    </Sheet>
  );
}

/** Files and screenshots: uploaded to the files service in the matter's folder, then added. */
export function FileSheet({ token, run, succeeded, busy, error, onClose, matterId, onAdded }: SheetProps & { matterId: string; onAdded: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    for (const [index, file] of files.entries()) {
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      const uploaded = await run(() => uploadFile(token, filePath(matterId, file.name), file, () => undefined));
      if (uploaded === undefined) return setProgress(null);
      const added = await run(() => addFile(token, matterId, { id: uploaded.id, path: uploaded.path, name: nameOf(uploaded.path), mediaType: uploaded.mediaType, size: uploaded.size }));
      if (!succeeded(added)) return setProgress(null);
    }
    setProgress(null);
    onAdded();
  };
  return (
    <Sheet title="Add files" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          Files or screenshots
          <input type="file" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        </label>
        <p className="muted">Kept in Drive, in the matter's folder.</p>
        {progress !== null && <p className="muted">{progress}</p>}
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy || files.length === 0}>
          Add {files.length > 1 ? `${files.length} files` : 'the file'}
        </button>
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

/** Matters to pick one from, as rows; the picked one is marked. */
export function MatterPick({ matters, picked, onPick, label }: { matters: MatterSummary[]; picked: string | null; onPick: (id: string) => void; label: string }) {
  return (
    <div className="card list pick" role="group" aria-label={label}>
      {matters.map((m) => (
        <button key={m.id} type="button" className="r" aria-pressed={picked === m.id} onClick={() => onPick(m.id)}>
          <div className="t">
            <b>{m.title}</b>
            <span>{m.time.kind === 'NONE' ? `${m.itemCount} ${m.itemCount === 1 ? 'item' : 'items'}` : when(m.time)}</span>
          </div>
          <div className="end">{picked === m.id ? '✓' : ''}</div>
        </button>
      ))}
    </div>
  );
}

/** Link this matter to another: blocks, before, part of, related. */
export function LinkMatterSheet({ token, run, succeeded, busy, error, onClose, matter, onLinked }: SheetProps & { matter: Matter; onLinked: () => void }) {
  const [kind, setKind] = useState<LinkInputKind>('BLOCKS');
  const [others, setOthers] = useState<MatterSummary[] | null>(null);
  const [other, setOther] = useState<string | null>(null);
  useEffect(() => {
    void run(async () => setOthers((await recentMatters(token)).filter((m) => m.id !== matter.id)));
  }, [run, token, matter.id]);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (other !== null && succeeded(await run(() => linkMatters(token, matter.id, kind, other)))) onLinked();
  };
  return (
    <Sheet title="Link a matter" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          How
          <select value={kind} onChange={(e) => setKind(e.target.value as LinkInputKind)}>
            {LINK_KINDS.map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <label>Which matter</label>
          {others === null ? <p className="muted">Loading…</p> : others.length === 0 ? <p className="muted">No other open matter.</p> : <MatterPick label="Which matter" matters={others} picked={other} onPick={setOther} />}
        </div>
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy || other === null}>
          Link them
        </button>
      </form>
    </Sheet>
  );
}

/** Close with one outcome line: what came of it, to find again later. */
export function CloseSheet({ token, run, succeeded, busy, error, onClose, matter, onClosed }: SheetProps & { matter: Matter; onClosed: () => void }) {
  const [outcome, setOutcome] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (succeeded(await run(() => closeMatter(token, matter.id, outcome)))) onClosed();
  };
  return (
    <Sheet title={`Close ${matter.title}`} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label>
          What came of it (one line)
          <input value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={500} placeholder="Booked for Dec 22, 10:00, reference 4471" autoFocus />
        </label>
        <p className="muted">The outcome line is what search finds later.</p>
        <ErrorNote message={error} />
        <button className="btn primary" disabled={busy}>
          Close it
        </button>
      </form>
    </Sheet>
  );
}

/** No reminders before a day ("quiet until 17 Jan"), or remind again. */
export function SnoozeSheet({ token, run, succeeded, busy, error, onClose, matter, onSnoozed }: SheetProps & { matter: Matter; onSnoozed: () => void }) {
  const [until, setUntil] = useState(matter.snoozedUntil ?? today());
  const save = async (value: string | null) => {
    if (succeeded(await run(() => snoozeMatter(token, matter.id, value)))) onSnoozed();
  };
  return (
    <Sheet title="Quiet until" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save(until);
        }}
      >
        <label>
          No reminders before
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </label>
        <ErrorNote message={error} />
        <div className="opts">
          <button className="btn primary" disabled={busy}>
            Keep it quiet
          </button>
          {matter.snoozedUntil !== null && (
            <button type="button" className="btn" disabled={busy} onClick={() => void save(null)}>
              Remind me again
            </button>
          )}
        </div>
      </form>
    </Sheet>
  );
}
