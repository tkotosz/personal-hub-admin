import { useCallback, useContext, useEffect, useRef, useState, type FormEvent } from 'react';
import { loadReminders, whenText, type AgendaEntry } from '../automations/agenda.ts';
import { reminderLink } from '../automations/reminders.ts';
import { useAvailable } from '../available.ts';
import { today } from '../ui/days.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { count, when } from '../ui/format.ts';
import { Back, Chips, ErrorNote, Facts, PageHead, Pill, Sheet } from '../ui/parts.tsx';
import { WithLinks } from '../ui/WithLinks.tsx';
import { useApi } from '../useApi.ts';
import { points } from './api.ts';
import { couponPath } from './coupons.ts';
import { Linked, LinkRow } from './Linked.tsx';
import { AGENTS, makerName, type Mind } from './makers.ts';
import { MindLabel, OwnerName } from './MindLabel.tsx';
import {
  addNote,
  attachFile,
  bookmarked,
  changeNote,
  contextMemory,
  createNote,
  deleteMemory,
  getMemory,
  happenedText,
  KINDS,
  kindName,
  listLine,
  listMemories,
  memoryId,
  memoryPath,
  propertyFacts,
  referenceView,
  removeNote,
  restoreMemory,
  searchMemories,
  undo,
  type Changed,
  type Found,
  type Kind,
  type ListPage,
  type Memory,
  type Note,
} from './memories.ts';

const LIST = '/brain/memories';
/** How far a memory's reminders are looked for. */
const REMINDER_YEARS = 2;

/** The brain's memories (`/brain/memories`): finding them, one of them (`/<mind>/<uuid>`), and a new note (`?new`). */
export function MemoryPages(props: PageProps) {
  if (props.path.startsWith(`${LIST}/`)) return <MemoryView key={props.path} {...props} id={memoryId(props.path)} />;
  return <Memories {...props} />;
}

const WHOSE = (owner: string): { value: Mind; label: string }[] => [{ value: 'OWNER', label: owner }, ...AGENTS];

/**
 * The four minds, one at a time (`?mind=claude`, the owner's when none is named): its memories, the
 * highest score first, of every kind or of one (`?kind=`), or those found by words (`?q=`).
 */
function Memories(props: PageProps) {
  const { token, search, navigate, onSessionExpired } = props;
  const { busy, error, run } = useApi(onSessionExpired);
  const words = (search.get('q') ?? '').trim();
  const owner = useContext(OwnerName);
  const minds = WHOSE(owner);
  const mind: Mind = minds.find((m) => m.value.toLowerCase() === search.get('mind'))?.value ?? 'OWNER';
  const kind: Kind | null = KINDS.find((k) => k.kind === search.get('kind'))?.kind ?? null;
  const [typed, setTyped] = useState(words);
  const [list, setList] = useState<ListPage | null>(null);
  const [found, setFound] = useState<Found | null>(null);

  const load = useCallback(
    () =>
      run(async () => {
        setList(null);
        setFound(null);
        if (words !== '') setFound(await searchMemories(token, words, kind, mind));
        else setList(await listMemories(token, mind, kind, null));
      }),
    [run, token, words, kind, mind],
  );
  useEffect(() => void load(), [load]);
  useEffect(() => setTyped(words), [words]);

  const address = (q: string, k: Kind | null, m: Mind = mind) => {
    const query = new URLSearchParams({ ...(m === 'OWNER' ? {} : { mind: m.toLowerCase() }), ...(q === '' ? {} : { q }), ...(k === null ? {} : { kind: k }) }).toString();
    return query === '' ? LIST : `${LIST}?${query}`;
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(address(typed.trim(), null));
  };
  const more = () =>
    run(async () => {
      if (list === null) return;
      const next = await listMemories(token, mind, kind, list.pageInfo.endCursor);
      setList({ ...next, nodes: [...list.nodes, ...next.nodes] });
    });
  const choices: { value: Kind | null; label: string }[] = [{ value: null, label: 'Everything' }, ...KINDS.map((k) => ({ value: k.kind, label: k.many }))];

  return (
    <>
      <PageHead title="Brain" sub="What the hub remembers.">
        {mind === 'OWNER' && (
          <button className="btn primary" onClick={() => navigate(`${LIST}?new`)}>
            New note
          </button>
        )}
      </PageHead>
      <Chips label="Whose memories" value={mind} choices={minds} onChange={(m) => navigate(address(words, kind, m))} />
      <form className="searchbar" role="search" onSubmit={submit}>
        <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Words, or what it was about…" aria-label="Search memories" />
        <button className="btn primary">Search</button>
      </form>
      <Chips label="Kind" value={kind} choices={choices} onChange={(k) => navigate(address(words, k))} />
      <ErrorNote message={error} onRetry={() => void load()} />
      {list === null && found === null && error === null && <p className="muted">Loading…</p>}
      {found?.meaningSkipped === true && <p className="muted">Only words were searched: search by meaning did not answer in time.</p>}
      {found !== null && (
        <div className="card list" aria-label="Found">
          {found.hits.length === 0 && <p className="muted empty">Nothing found.</p>}
          {found.hits.map(({ memory, matchedIn }) => (
            <LinkRow key={memory.id} to={memoryPath(memory.id)} navigate={navigate} title={memory.title} sub={[kindName(memory.kind), memory.happenedFrom === null ? null : when(memory.happenedFrom), matchedIn.length === 0 ? null : `in ${matchedIn.join(', ')}`].filter((s) => s !== null).join(' · ')} end={<MindLabel id={memory.id} />} />
          ))}
        </div>
      )}
      {list !== null && (
        <>
          <p className="muted">{count(list.totalCount)} in all</p>
          <div className="card list" aria-label="Memories">
            {list.nodes.length === 0 && <p className="muted empty">None yet.</p>}
            {list.nodes.map((m) => (
              <LinkRow key={m.id} to={memoryPath(m.id)} navigate={navigate} title={m.title} sub={listLine(m, kind === null)} end={<><MindLabel id={m.id} />{m.score !== 0 && <span className="score">{points(m.score)}</span>}</>} />
            ))}
            {list.pageInfo.hasNextPage && (
              <button className="btn more" disabled={busy} onClick={() => void more()}>
                Load more
              </button>
            )}
          </div>
        </>
      )}
      {search.has('new') && <NewNote {...props} />}
    </>
  );
}

function NewNote({ token, navigate, onSessionExpired }: PageProps) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  // The memory is made first, its text after it: when only the text failed, trying again must not make a second one.
  const made = useRef<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (made.current === null) {
      const result = await run(() => createNote(token, title.trim()));
      if (!succeeded(result) || result?.memory == null) return;
      made.current = result.memory.id;
    }
    const id = made.current;
    if (text.trim() !== '' && !succeeded(await run(() => addNote(token, id, text.trim())))) return;
    navigate(memoryPath(id));
  };
  return (
    <Sheet title="New note" onClose={() => navigate(LIST)}>
      <form className="form" onSubmit={(e) => void save(e)}>
        <label>
          Title
          <input required maxLength={500} disabled={made.current !== null} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Text
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy || title.trim() === ''}>
          Keep
        </button>
      </form>
      <ErrorNote message={error === null || made.current === null ? error : `The note is kept, but not its text. Try again. (${error})`} />
    </Sheet>
  );
}

function MemoryView({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const available = useAvailable();
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [memory, setMemory] = useState<Memory | null | undefined>(undefined);
  const [reminders, setReminders] = useState<AgendaEntry[]>([]);
  const [notice, setNotice] = useState<{ text: string; actionId: string | null } | null>(null);
  const [writing, setWriting] = useState<Note | 'new' | null>(null);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const load = useCallback(() => run(async () => setMemory(await getMemory(token, id))), [run, token, id]);
  useEffect(() => void load(), [load]);

  // Beside the memory: a failing automations service leaves the page as it is, only without them.
  const automations = available.queries.has('automationAgenda');
  useEffect(() => {
    if (!automations) return;
    loadReminders(token, today(), REMINDER_YEARS).then(
      (all) => setReminders(all.filter((r) => contextMemory((r.definition as { context?: unknown } | null)?.context) === id)),
      () => undefined,
    );
  }, [automations, token, id]);

  /** Makes a change, reads the memory again and says what was done, with its Undo. */
  const act = async (make: () => Promise<Changed>, said: string, undoable = true): Promise<boolean> => {
    const result = await run(make);
    if (!succeeded(result) || result === undefined) return false;
    await load();
    setNotice({ text: said, actionId: undoable ? result.actionId : null });
    return true;
  };

  const back = <Back to={LIST} label="Brain" navigate={navigate} />;
  if (memory === undefined) return <>{back}{error === null ? <p className="muted">Loading…</p> : <ErrorNote message={error} onRetry={() => void load()} />}</>;
  if (memory === null) return <>{back}<p className="muted">There is no such memory.</p></>;

  const deleted = memory.deletedAt !== null;
  const place = memory.happenedIn;
  const page = bookmarked(memory);
  const write = (note: Note | 'new') => {
    setText(note === 'new' ? '' : note.text);
    setError(null);
    setWriting(note);
  };
  const saveNote = async (e: FormEvent) => {
    e.preventDefault();
    if (writing === null) return;
    const saved = writing === 'new' ? await act(() => addNote(token, id, text.trim()), 'Note added.') : await act(() => changeNote(token, writing.id, text.trim()), 'Note changed.');
    if (saved) setWriting(null);
  };
  const attach = async (file: File | undefined) => {
    if (file === undefined) return;
    setUploading(0);
    await act(() => attachFile(token, memory, file, setUploading), `Attached ${file.name}.`);
    setUploading(null);
    if (picker.current !== null) picker.current.value = '';
  };

  return (
    <>
      {back}
      <PageHead title={memory.title} sub={<><MindLabel id={id} /> {[kindName(memory.kind), happenedText(memory.happenedFrom, memory.happenedTo)].filter((s) => s !== null).join(' · ')}</>}>
        {memory.kind === 'COUPON' && !deleted && (
          <button className="btn primary" onClick={() => navigate(couponPath(id))}>
            Show the barcode
          </button>
        )}
        {page !== null && (
          <a className="btn primary" href={page} target="_blank" rel="noreferrer">
            Open the page
          </a>
        )}
      </PageHead>
      <ErrorNote message={writing === null ? error : null} />
      {notice !== null && (
        <p className="ok" role="status">
          {notice.text}{' '}
          {notice.actionId !== null && (
            <button className="btn small" disabled={busy} onClick={() => void act(() => undo(token, notice.actionId!), 'Undone.', false)}>
              Undo
            </button>
          )}
        </p>
      )}
      {deleted && (
        <p className="status-line">
          <Pill tone="bad">deleted</Pill>
          <button className="btn small" disabled={busy} onClick={() => void act(() => restoreMemory(token, id), 'Restored.', false)}>
            Restore
          </button>
        </p>
      )}

      <div className="card">
        <Facts
          facts={[
            ...propertyFacts(memory.properties),
            ['Also called', memory.aliases.map((a) => a.name).join(', ')],
            ['Happened in', place === null ? null : <a key="in" href={memoryPath(place.id)} onClick={(e) => { e.preventDefault(); navigate(memoryPath(place.id)); }}>{place.title}</a>],
            ['Why', memory.why],
            ['Applies when', memory.appliesWhen],
            ['In the words', memory.evidence === null ? null : <span key="words" className="prose">{memory.evidence}</span>],
            ['Known from', memory.origin],
            ['Kept', `${when(memory.recordedAt)}, by ${makerName(memory.madeBy)}`],
          ]}
        />
      </div>

      <h2>Notes</h2>
      <div className="card list" aria-label="Notes">
        {memory.notes.length === 0 && <p className="muted empty">No notes.</p>}
        {memory.notes.map((n) => (
          <div className="r" key={n.id}>
            <div className="t wrap">
              <b className="prose note">
                <WithLinks text={n.text} />
              </b>
              <span>
                {when(n.writtenAt)}, by {makerName(n.madeBy)}
                {!deleted && (
                  <>
                    <button className="btn small quiet" disabled={busy} onClick={() => write(n)}>
                      Edit
                    </button>
                    <button className="btn small quiet" disabled={busy} onClick={() => void act(() => removeNote(token, n.id), 'Note removed.')}>
                      Remove
                    </button>
                  </>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>
      {!deleted && (
        <p>
          <button className="btn" disabled={busy} onClick={() => write('new')}>
            Add a note
          </button>
        </p>
      )}

      {(reminders.length > 0 || (automations && !deleted)) && <h2>Reminders</h2>}
      {reminders.length > 0 && (
        <div className="card list" aria-label="Reminders">
          {reminders.map((r) => (
            <LinkRow key={r.id} to={reminderLink(r.id)} navigate={navigate} title={r.title} sub={whenText(r)} />
          ))}
        </div>
      )}
      {automations && !deleted && (
        <p>
          <button className="btn" onClick={() => navigate(`/reminders?new&about=${encodeURIComponent(id)}`)}>
            Remind me about it
          </button>
        </p>
      )}

      {(memory.references.length > 0 || !deleted) && (
        <>
          <h2>Files and records</h2>
          {memory.references.length > 0 && <div className="card list" aria-label="Files and records">
            {memory.references.map((r) => {
              const { title, sub, to, outside } = referenceView(r);
              if (to !== null && !outside) return <LinkRow key={r.id} to={to} navigate={navigate} title={title} sub={sub} />;
              const inside = (
                <div className="t">
                  <b>{title}</b>
                  <span>{sub}</span>
                </div>
              );
              return to === null ? (
                <div className="r" key={r.id}>{inside}</div>
              ) : (
                <a className="r link" key={r.id} href={to} target="_blank" rel="noreferrer">{inside}</a>
              );
            })}
          </div>}
          {!deleted && (
            <p>
              <button className="btn" disabled={busy || uploading !== null} onClick={() => picker.current?.click()}>
                {uploading === null ? 'Attach a file' : `Uploading… ${Math.round(uploading * 100)}%`}
              </button>
              <input ref={picker} type="file" hidden aria-label="File to attach" onChange={(e) => void attach(e.target.files?.[0])} />
            </p>
          )}
        </>
      )}

      <Linked links={memory.links} navigate={navigate} />

      {memory.happenedHereCount > 0 && (
        <>
          <h2>Happened here ({count(memory.happenedHereCount)})</h2>
          <div className="card list" aria-label="Happened here">
            {memory.happenedHere.map((m) => (
              <LinkRow key={m.id} to={memoryPath(m.id)} navigate={navigate} title={m.title} sub={[kindName(m.kind), m.happenedFrom === null ? null : when(m.happenedFrom)].filter((s) => s !== null).join(' · ')} end={<MindLabel id={m.id} />} />
            ))}
          </div>
        </>
      )}

      {!deleted && (
        <div className="opts">
          <button className="btn danger" disabled={busy} onClick={() => setAsking(true)}>
            Delete
          </button>
        </div>
      )}
      {asking && (
        <div className="confirm" role="alert">
          Delete this memory? It can be restored here.
          {reminders.length > 0 && ` Its ${reminders.length === 1 ? 'reminder stays' : `${reminders.length} reminders stay`}.`}
          <button className="btn danger" disabled={busy} onClick={() => void act(() => deleteMemory(token, id), 'Deleted.', false).then(() => setAsking(false))}>
            Delete the memory
          </button>
          <button className="btn quiet" onClick={() => setAsking(false)}>
            Keep
          </button>
        </div>
      )}
      {writing !== null && (
        <Sheet title={writing === 'new' ? 'New note' : 'Edit note'} onClose={() => setWriting(null)}>
          <form className="form" onSubmit={(e) => void saveNote(e)}>
            <label>
              Text
              <textarea rows={8} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <button className="btn primary" disabled={busy || text.trim() === ''}>
              Save
            </button>
          </form>
          <ErrorNote message={error} />
        </Sheet>
      )}
    </>
  );
}
