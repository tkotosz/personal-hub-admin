import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { nameOf, uploadFile } from '../files/api.ts';
import { MatterPick } from './MatterSheets.tsx';
import { addFile, addLink, addNote, createMatter, filePath, recentMatters, type MatterSummary } from './api.ts';
import { shortUrl } from './format.ts';
import { forgetOldShared, forgetShared, readShared, sharedFile, sharedNote, sharedUrl, type Shared } from './shared.ts';
import { useApi } from '../useApi.ts';
import { ErrorNote, PageHead } from '../ui/parts.tsx';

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
  useEffect(() => {
    void load();
  }, [load]);

  if (shared === undefined) return <p className="muted">Loading…</p>;
  if (shared === null) {
    return (
      <>
        <PageHead title="Nothing shared" />
        <p className="muted">It was added already, or more than a day ago. Share it again from the app it is in.</p>
        <button className="btn" onClick={() => navigate('/matters')}>
          Go to Matters
        </button>
      </>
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
      if (!succeeded(await run(() => addFile(token, matterId, { id: uploaded.id, path: uploaded.path, name: nameOf(uploaded.path), mediaType: uploaded.mediaType, size: uploaded.size })))) return setProgress(null);
    }
    setProgress(null);
    if (note.trim() !== '' && !succeeded(await run(() => addNote(token, matterId, note)))) return;
    await forgetShared(id, shared);
    navigate(`/matters/${matterId}`);
  };

  return (
    <>
      <PageHead title="Add to a matter" />
      <div className="card list">
        {url !== null && (
          <div className="r">
            <span className="ic svc-matters" aria-hidden="true">↗</span>
            <div className="t">
              <b>{shared.title.trim() || shortUrl(url)}</b>
              <span>{shortUrl(url)}</span>
            </div>
          </div>
        )}
        {shared.files.map((file) => (
          <div key={file.key} className="r">
            <span className="ic svc-matters" aria-hidden="true">{file.type.startsWith('image/') ? '▣' : '▤'}</span>
            <div className="t">
              <b>{file.name}</b>
              <span>{file.type}</span>
            </div>
          </div>
        ))}
        {url === null && shared.files.length === 0 && (
          <div className="r">
            <span className="ic svc-matters" aria-hidden="true">✎</span>
            <div className="t wrap">
              <b className="prose note">{shared.text}</b>
            </div>
          </div>
        )}
      </div>
      <ErrorNote message={error} />
      <form className="form" onSubmit={(e) => void add(e)}>
        <div className="field">
          <label>Matter</label>
          <div className="card list pick" role="group" aria-label="New matter">
            <button type="button" className="r" aria-pressed={target === 'new'} onClick={() => setTarget('new')}>
              <span className="ic svc-matters" aria-hidden="true">+</span>
              <div className="t">
                <b>New matter from this</b>
                <span>no time</span>
              </div>
              <div className="end">{target === 'new' ? '✓' : ''}</div>
            </button>
          </div>
          {matters === null ? <p className="muted">Loading your matters…</p> : <MatterPick label="Matter" matters={matters} picked={target} onPick={setTarget} />}
        </div>
        <label>
          Note (optional)
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {progress !== null && <p className="muted">{progress}</p>}
        <button className="btn primary" disabled={busy || target === null}>
          Add
        </button>
      </form>
    </>
  );
}
