import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { addAddress, addNote, attachFile, createBookmark, createNote, kindName, memoryAt, memoryPath, restoreMemory, searchMemories, siteOf, type Kind } from '../brain/memories.ts';
import { ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { forgetOldShared, forgetShared, noteFor, noteWith, pageAddress, readShared, sharedFile, sharedNote, sharedTitle, sharedUrl, type Shared } from './shared.ts';

type Props = { token: string; id: string; onSessionExpired: () => void; navigate: (path: string) => void };
type Target = { id: string; kind: Kind };
type Found = Target & { title: string };
/** The memory that has the shared page's address already. */
type Known = Found & { deleted: boolean };

const TYPING_MS = 300;
const MOST_FOUND = 8;

const pageOf = (shared: Shared): string | null => {
  const url = sharedUrl(shared);
  return url === null ? null : pageAddress(url);
};

/**
 * `/share/<id>`: what Android's share sheet sent to the installed app (a link, text, pictures or
 * files), kept in the brain: a link as a bookmark, anything else as a note, or added to a memory
 * found by typing. A page kept already is not kept twice: the memory that has it is chosen instead.
 */
export function ShareScreen({ token, id, onSessionExpired, navigate }: Props) {
  const { busy, error, run, succeeded } = useApi(onSessionExpired);
  const [shared, setShared] = useState<Shared | null | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [words, setWords] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [known, setKnown] = useState<Known | null>(null);
  /** What it becomes, or the memory it goes to. */
  const [target, setTarget] = useState<Found | 'BOOKMARK' | 'NOTE'>('NOTE');
  const [progress, setProgress] = useState<string | null>(null);
  // What is kept already: when a later step fails, trying again goes on from there and keeps nothing twice.
  const kept = useRef<{ memory: Target | null; address: boolean; note: boolean; files: number }>({ memory: null, address: false, note: false, files: 0 });
  const [started, setStarted] = useState(false);
  const looked = useRef(false);

  /** Looks for the memory that has the page already and chooses it: true when there is one, undefined when it could not look. */
  const look = useCallback(
    (page: string) =>
      run(async () => {
        const memory = await memoryAt(token, page);
        looked.current = true;
        if (memory === null) return false;
        const has = { id: memory.id, kind: memory.kind, title: memory.title, deleted: memory.deletedAt !== null };
        setKnown(has);
        setTarget(has);
        return true;
      }),
    [run, token],
  );

  useEffect(() => {
    void forgetOldShared();
    void readShared(id).then(async (read) => {
      if (read !== null) {
        setTitle(sharedTitle(read));
        setText(sharedNote(read));
        const page = pageOf(read);
        if (page !== null) {
          setTarget('BOOKMARK');
          await look(page);
        }
      }
      setShared(read);
    });
  }, [id, look]);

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

  const page = pageOf(shared);
  const chosen = typeof target === 'string' ? null : target;
  const hasPage = target === 'BOOKMARK' || (known !== null && chosen?.id === known.id);

  const keep = async (event: FormEvent) => {
    event.preventDefault();
    const done = kept.current;
    // Without the answer a second bookmark could be made; one found now is shown first.
    if (target === 'BOOKMARK' && page !== null && !looked.current && (await look(page)) !== false) return;
    if (done.memory === null) {
      if (chosen !== null) {
        if (known?.deleted === true && chosen.id === known.id && !succeeded(await run(() => restoreMemory(token, known.id)))) return;
        done.memory = chosen;
      } else {
        const created = await run(() => (target === 'BOOKMARK' && page !== null ? createBookmark(token, title.trim(), page) : createNote(token, title.trim())));
        if (!succeeded(created) || created?.memory == null) return;
        done.memory = { id: created.memory.id, kind: target === 'BOOKMARK' ? 'BOOKMARK' : 'NOTE' };
      }
      setStarted(true);
    }
    const memory = done.memory;
    if (target === 'BOOKMARK' && page !== null && !done.address && !succeeded(await run(() => addAddress(token, memory.id, page, title.trim())))) return;
    done.address = true;
    const words = hasPage ? text.trim() : noteWith(text, page);
    const note = chosen === null || hasPage ? words : noteFor(shared, words);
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

  const choice = (key: string, name: string, sub: string, is: boolean, choose: () => void) => (
    <button key={key} type="button" className="r" aria-pressed={is} disabled={started} onClick={choose}>
      <div className="t">
        <b>{name}</b>
        <span>{sub}</span>
      </div>
      <div className="end">{is ? '✓' : ''}</div>
    </button>
  );
  // A memory chosen stays in sight when the words change, and so does the one that has the page.
  const others = (found ?? []).filter((m) => m.id !== known?.id);
  const listed = chosen === null || chosen.id === known?.id || others.some((m) => m.id === chosen.id) ? others : [chosen, ...others];

  return (
    <>
      <PageHead title="Keep in the brain" />
      {(page !== null || shared.files.length > 0) && (
        <div className="card list" aria-label="Shared">
          {page !== null && (
            <a className="r link" href={page} target="_blank" rel="noreferrer">
              <span className="ic svc-files" aria-hidden="true">↗</span>
              <div className="t">
                <b>{siteOf(page)}</b>
                <span>{page}</span>
              </div>
            </a>
          )}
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
            {known !== null && choice(known.id, known.title, `${kindName(known.kind)} · ${known.deleted ? 'has this page, deleted: Keep brings it back' : 'has this page already'}`, chosen?.id === known.id, () => setTarget(known))}
            {page !== null && known === null && choice('bookmark', 'New bookmark', 'to find the page again', target === 'BOOKMARK', () => setTarget('BOOKMARK'))}
            {choice('note', 'New note', 'on its own', target === 'NOTE', () => setTarget('NOTE'))}
            {listed.map((m) => choice(m.id, m.title, kindName(m.kind), chosen?.id === m.id, () => setTarget(m)))}
          </div>
          {found?.length === 0 && <p className="muted">Nothing found.</p>}
          <input type="search" value={words} disabled={started} onChange={(e) => setWords(e.target.value)} placeholder="Or find a memory to add it to…" aria-label="Find a memory" />
        </div>
        {chosen === null && (
          <label>
            Title
            <input required maxLength={500} disabled={started} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
        )}
        <label>
          {hasPage ? 'Note (optional)' : 'Text'}
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {progress !== null && <p className="muted">{progress}</p>}
        <button className="btn primary" disabled={busy || (chosen === null && title.trim() === '')}>
          Keep
        </button>
      </form>
      <ErrorNote message={error === null || !started ? error : `Not everything is kept yet. Try again. (${error})`} />
    </>
  );
}
