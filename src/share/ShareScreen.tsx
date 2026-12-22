import { useEffect, useRef, useState, type FormEvent } from 'react';
import { addNote, attachFile, createNote, kindName, memoryPath, searchMemories, type Kind } from '../brain/memories.ts';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { forgetOldShared, forgetShared, noteFor, readShared, sharedFile, sharedText, sharedTitle, type Shared } from './shared.ts';

type Props = { token: string; id: string; onSessionExpired: () => void; navigate: (path: string) => void };
type Target = { id: string; kind: Kind };
type Found = Target & { title: string };

const TYPING_MS = 300;
const MOST_FOUND = 8;

/**
 * `/share/<id>`: what Android's share sheet sent to the installed app (a link, text, pictures or
 * files), kept in the brain: as a new note, chosen already, or added to a memory found by typing.
 */
export function ShareScreen({ token, id, onSessionExpired, navigate }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [shared, setShared] = useState<Shared | null | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [words, setWords] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  /** The memory it goes to; null: a new note. */
  const [target, setTarget] = useState<Found | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  // What is kept already: when a later step fails, trying again goes on from there and keeps nothing twice.
  const kept = useRef<{ memory: Target | null; note: boolean; files: number }>({ memory: null, note: false, files: 0 });
  const [started, setStarted] = useState(false);

  useEffect(() => {
    void forgetOldShared();
    void readShared(id).then((read) => {
      setShared(read);
      if (read === null) return;
      setTitle(sharedTitle(read));
      setText(sharedText(read));
    });
  }, [id]);

  useEffect(() => {
    if (words.trim() === '') return setFound(null);
    let current = true;
    const timer = setTimeout(
      () =>
        void run(() => searchMemories(token, words.trim(), null)).then((result) => {
          if (current && result !== undefined) setFound(result.hits.slice(0, MOST_FOUND).map((h) => h.memory));
        }),
      TYPING_MS,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [run, token, words]);

  if (shared === undefined) return <p className="muted">Loading…</p>;
  if (shared === null) {
    return (
      <>
        <PageHead title="Nothing shared" />
        <p className="muted">It was kept already, or shared more than a day ago. Share it again from the app it is in.</p>
        <button className="btn" onClick={() => navigate('/brain/memories')}>
          Go to Brain
        </button>
      </>
    );
  }

  const keep = async (event: FormEvent) => {
    event.preventDefault();
    const done = kept.current;
    if (done.memory === null) {
      if (target !== null) done.memory = target;
      else {
        const created = await run(() => createNote(token, title.trim()));
        if (!succeeded(created) || created?.memory == null) return;
        done.memory = { id: created.memory.id, kind: 'NOTE' };
      }
      setStarted(true);
    }
    const memory = done.memory;
    const note = target === null ? text.trim() : noteFor(shared, text);
    if (!done.note && note !== '' && !succeeded(await run(() => addNote(token, memory.id, note)))) return;
    done.note = true;
    for (const [index, file] of shared.files.entries()) {
      if (index < done.files) continue;
      const attached = await run(async () => {
        const read = await sharedFile(file);
        if (read === null) throw new Error(`${file.name} is not here any more: share it again.`);
        return attachFile(token, memory, read, (fraction) => setProgress(`Uploading ${index + 1} of ${shared.files.length}: ${Math.round(fraction * 100)}%`));
      });
      setProgress(null);
      if (!succeeded(attached)) return;
      done.files = index + 1;
    }
    await forgetShared(id, shared);
    navigate(memoryPath(memory.id));
  };

  const choice = (key: string, name: string, sub: string, chosen: boolean, choose: () => void) => (
    <button key={key} type="button" className="r" aria-pressed={chosen} disabled={started} onClick={choose}>
      <div className="t">
        <b>{name}</b>
        <span>{sub}</span>
      </div>
      <div className="end">{chosen ? '✓' : ''}</div>
    </button>
  );
  // A memory chosen stays in sight when the words change.
  const listed = target === null || found?.some((m) => m.id === target.id) ? (found ?? []) : [target, ...(found ?? [])];

  return (
    <>
      <PageHead title="Keep in the brain" />
      {shared.files.length > 0 && (
        <div className="card list" aria-label="Shared files">
          {shared.files.map((file) => (
            <div key={file.key} className="r">
              <span className="ic svc-files" aria-hidden="true">{file.type.startsWith('image/') ? '▣' : '▤'}</span>
              <div className="t">
                <b>{file.name}</b>
                <span>{file.type}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <form className="form" onSubmit={(e) => void keep(e)}>
        <div className="field">
          <div className="card list pick" role="group" aria-label="Where to">
            {choice('new', 'New note', 'on its own', target === null, () => setTarget(null))}
            {listed.map((m) => choice(m.id, m.title, kindName(m.kind), target?.id === m.id, () => setTarget(m)))}
          </div>
          {found?.length === 0 && <p className="muted">Nothing found.</p>}
          <input type="search" value={words} disabled={started} onChange={(e) => setWords(e.target.value)} placeholder="Or find a memory to add it to…" aria-label="Find a memory" />
        </div>
        {target === null && (
          <label>
            Title
            <input required maxLength={500} disabled={started} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}
        <label>
          Text
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {progress !== null && <p className="muted">{progress}</p>}
        <button className="btn primary" disabled={busy || (target === null && title.trim() === '')}>
          Keep
        </button>
      </form>
      <ErrorNote message={error === null || !started ? error : `Not everything is kept yet. Try again. (${error})`} />
    </>
  );
}
