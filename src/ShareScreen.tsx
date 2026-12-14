import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { uploadFile } from './files.ts';
import { Icon } from './MattersIcons.tsx';
import { addFile, addLink, addNote, createMatter, filePath, recentMatters, type MatterSummary } from './matters.ts';
import { shortUrl, when } from './matters-format.ts';
import { forgetOldShared, forgetShared, readShared, sharedFile, sharedNote, sharedUrl, type Shared } from './shared.ts';
import { useApi } from './useApi.ts';
import './matters.css';

type Props = { token: string; id: string; onSessionExpired: () => void; navigate: (path: string) => void };

/**
 * `/share/<id>`: what Android's share sheet sent to the installed app (a link, text, pictures or
 * files), added to a matter in two taps: pick one (recently touched first) or start a new one
 * from it, maybe with a note, Add.
 */
export function ShareScreen({ token, id, onSessionExpired, navigate }: Props) {
  const { busy, error, run, succeeded, setError } = useApi(onSessionExpired);
  const [shared, setShared] = useState<Shared | null | undefined>(undefined);
  const [matters, setMatters] = useState<MatterSummary[] | null>(null);
  const [target, setTarget] = useState<string | 'new' | null>(null);
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    void forgetOldShared();
    void readShared(id).then((found) => {
      setShared(found);
      if (found !== null) setNote(sharedNote(found));
    });
  }, [id]);
  const load = useCallback(() => run(async () => setMatters(await recentMatters(token))), [run, token]);
  useEffect(() => void load(), [load]);

  if (shared === undefined) return <main className="matters"><p className="m-ok">Loading…</p></main>;
  if (shared === null) {
    return (
      <main className="matters">
        <div className="m-page">
          <div className="m-stop"><h1>Nothing shared</h1></div>
          <p className="m-ok">It was added already, or more than a day ago. Share it again from the app it is in.</p>
          <button className="m-act" style={{ margin: '12px 20px' }} onClick={() => navigate('/matters')}>Go to Now</button>
        </div>
      </main>
    );
  }

  const url = sharedUrl(shared);
  const title = shared.title.trim() || (url !== null ? shortUrl(url) : shared.files[0]?.name ?? shared.text.slice(0, 80));

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (target === null) return;
    setError(null);
    let matterId = target;
    if (target === 'new') {
      const created = await run(() => createMatter(token, title || 'Shared', { kind: 'NONE' }));
      if (!succeeded(created) || !created?.matter) return;
      matterId = created.matter.id;
    }
    if (url !== null && !succeeded(await run(() => addLink(token, matterId, url, shared.title.trim() || null)))) return;
    for (const [index, file] of shared.files.entries()) {
      setProgress(`Uploading ${index + 1} of ${shared.files.length}…`);
      const blob = await sharedFile(file);
      if (blob === null) continue;
      const uploaded = await run(() => uploadFile(token, filePath(matterId, file.name), blob, () => undefined));
      if (uploaded === undefined) return setProgress(null);
      if (!succeeded(await run(() => addFile(token, matterId, { id: uploaded.id, path: uploaded.path, name: uploaded.name, mediaType: uploaded.mediaType, size: uploaded.size })))) return setProgress(null);
    }
    setProgress(null);
    if (note.trim() !== '' && !succeeded(await run(() => addNote(token, matterId, note)))) return;
    await forgetShared(id, shared);
    navigate(`/matters/${matterId}`);
  };

  return (
    <main className="matters">
      <div className="m-page">
        <div className="m-stop">
          <h1>Add to a matter</h1>
          <div className="m-shared">
            {url !== null && <><b>{shared.title.trim() || shortUrl(url)}</b><span><Icon name="link" /> {shortUrl(url)}</span></>}
            {shared.files.map((file) => <span key={file.key}><Icon name={file.type.startsWith('image/') ? 'image' : 'file'} /> {file.name}</span>)}
            {url === null && shared.files.length === 0 && <b>{shared.text}</b>}
          </div>
        </div>
        {error !== null && <p className="m-error" role="alert">{error}</p>}
        <form className="m-sec" onSubmit={(e) => void add(e)}>
          <div className="m-pick" role="group" aria-label="Matter">
            <button type="button" className="m-newm" aria-pressed={target === 'new'} onClick={() => setTarget('new')}>
              <Icon name="plus" /><b>New matter from this</b><span>no time</span>
            </button>
            {matters === null ? <p className="m-note">Loading your matters…</p> : matters.map((m) => (
              <button key={m.id} type="button" aria-pressed={target === m.id} onClick={() => setTarget(m.id)}>
                <Icon name="folder" /><b>{m.title}</b><span>{m.time.kind === 'NONE' ? `${m.itemCount} items` : when(m.time)}</span>
              </button>
            ))}
          </div>
          <label htmlFor="m-share-note" style={{ display: 'block', fontWeight: 600, fontSize: 14, margin: '14px 0 6px' }}>Note (optional)</label>
          <textarea id="m-share-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} style={{ width: '100%', border: '1.5px solid var(--m-line)', borderRadius: 14, padding: '11px 12px', background: 'var(--m-soft)', color: 'var(--m-ink)', font: 'inherit' }} />
          {progress !== null && <p className="m-note">{progress}</p>}
          <button className="m-primary" disabled={busy || target === null}>Add</button>
        </form>
      </div>
    </main>
  );
}
