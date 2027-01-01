import { Picture, PicturesFrom, useOver } from '@tkotosz/adventure-kit/ui';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { SessionExpired, type UserError } from '../api.ts';
import { downloadFile, nameOf, uploadBeside } from '../files/api.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useApi } from '../useApi.ts';
import { getKit, setKitPhotos, type KitPhoto, type WholeKit } from './api.ts';
import './photos.css';
import { middleOf, MOST_PHOTOS, photoPath, withoutPhoto, withPhoto, withTitle, type PhotosChange } from './photos.ts';

type Props = {
  kit: WholeKit;
  token: string;
  /** Takes the kit as it is now into the page; null when it is gone. */
  onKit: (now: WholeKit | null) => void;
  onSessionExpired: () => void;
};
type Over = { sheet: 'add' } | { sheet: 'photo'; photo: KitPhoto };

/** One or two photos of a kit all packed, with the outlines of its bags. Those are traced by Claude: here they are only shown. */
export function KitPhotos({ kit, token, onKit, onSessionExpired }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close, isOpen] = useOver<Over>();
  const [uploaded, setUploaded] = useState<number | null>(null);
  /** The last file put into the hub: when only the kit could not be saved, it is not sent again. */
  const last = useRef<{ file: File; photo: KitPhoto } | null>(null);
  const [isTakenOff, setIsTakenOff] = useState(false);
  useEffect(() => setError(null), [over, setError]);

  /** Changes the photos the kit has; once more on the kit as it is now when it was changed elsewhere, as Claude does when it traces the bags. */
  const change = async (prepare: () => Promise<PhotosChange> | PhotosChange, elsewhere: string): Promise<boolean> => {
    const from = over;
    setIsTakenOff(false);
    const answer = await run(async (): Promise<{ userErrors: UserError[] }> => {
      const to = await prepare();
      const save = async (now: WholeKit | null, isLast: boolean): Promise<{ userErrors: UserError[] }> => {
        const photos = now === null ? null : to(now.photos);
        if (now === null || photos === null) return { userErrors: [{ path: null, code: 'ELSEWHERE', message: elsewhere }] };
        if (photos === now.photos) return { userErrors: [] };
        const { kit: saved, userErrors } = await setKitPhotos(token, now, photos);
        if (saved !== null) onKit(saved);
        if (isLast || !userErrors.some(({ code }) => code === 'KIT_CHANGED')) return { userErrors };
        const changed = await getKit(token, now.id);
        onKit(changed);
        return save(changed, true);
      };
      return save(kit, false);
    });
    const isDone = succeeded(answer);
    if (isDone && from !== null && isOpen(from)) close();
    return isDone;
  };
  const add = async (file: File, title: string | null) => {
    await change(async () => {
      if (last.current?.file !== file) last.current = { file, photo: await putPhoto(token, kit.id, file, setUploaded) };
      return withPhoto({ ...last.current.photo, title });
    }, `The photo is not added: the kit has ${MOST_PHOTOS} photos by now, or is gone.`);
    setUploaded(null);
  };
  const gone = 'The photo was taken off elsewhere in the meantime, so nothing was saved.';

  return (
    <section className="kit-photos" aria-label="Photos">
      {kit.photos.length > 0 && (
        <div className="all">
          {kit.photos.map((photo) => (
            <PhotoOfKit key={photo.fileId} photo={photo} kit={kit} token={token} onChange={() => open({ sheet: 'photo', photo })} onSessionExpired={onSessionExpired} />
          ))}
        </div>
      )}
      {kit.photos.length < MOST_PHOTOS && (
        <p className="opts">
          <button type="button" className="btn small" disabled={busy} onClick={() => open({ sheet: 'add' })}>
            {uploaded !== null ? uploadingText(uploaded) : kit.photos.length === 0 ? 'Add a photo' : 'Add another photo'}
          </button>
          {kit.photos.length === 0 && <span className="muted">One or two of it all packed.</span>}
        </p>
      )}
      {isTakenOff && (
        <p className="ok" role="status">
          The photo is off the kit.
        </p>
      )}
      {over === null && <ErrorNote message={error} />}
      {over?.sheet === 'add' && (
        <Sheet title="Add a photo" onClose={close}>
          <AddPhoto busy={busy} action={uploaded !== null ? uploadingText(uploaded) : busy ? 'Saving…' : 'Add'} onSave={(file, title) => void add(file, title)} />
          <ErrorNote message={error} />
        </Sheet>
      )}
      {over?.sheet === 'photo' && (
        <Sheet title="The photo" onClose={close}>
          <ChangePhoto
            photo={over.photo}
            busy={busy}
            onSave={(title) => void change(() => withTitle(over.photo.fileId, title), gone)}
            onTakeOff={() => void change(() => withoutPhoto(over.photo.fileId), gone).then(setIsTakenOff)}
          />
          <ErrorNote message={error} />
        </Sheet>
      )}
    </section>
  );
}

const uploadingText = (fraction: number): string => (fraction < 1 ? `Uploading… ${Math.round(fraction * 100)}%` : 'Saving…');

/** Puts a photo into the kit's folder in the hub. */
async function putPhoto(token: string, kitId: string, file: File, onProgress: (fraction: number) => void): Promise<KitPhoto> {
  const { width, height } = await shownSize(file);
  onProgress(0);
  const { id, path, mediaType, size } = await uploadBeside(token, photoPath(kitId, file.name), file, onProgress);
  return { fileId: id, path, name: nameOf(path), mediaType, size, title: null, width, height, outlines: [] };
}

/** Its sides as it is shown: a phone writes an upright photo lying, and says how to turn it. */
async function shownSize(file: File): Promise<{ width: number; height: number }> {
  const address = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = address;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } catch {
    throw new Error('This file can’t be shown as a photo. Choose a JPEG, a PNG or a WebP.');
  } finally {
    URL.revokeObjectURL(address);
  }
}

type PhotoProps = { photo: KitPhoto; kit: WholeKit; token: string; onChange: () => void; onSessionExpired: () => void };

/** A photo with the outlines of its bags. Names of bags side by side would cover each other: numbers stand there, and the names below. */
function PhotoOfKit({ photo, kit, token, onChange, onSessionExpired }: PhotoProps) {
  const { fileId, title, width, height, outlines } = photo;
  const [problem, setProblem] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const pictures = usePictures(async (id) => {
    try {
      return await downloadFile(token, id);
    } catch (e) {
      if (e instanceof SessionExpired) onSessionExpired();
      setProblem(e instanceof Error ? e.message : String(e));
      throw e;
    }
  });
  const picture = useMemo(() => ({ id: fileId, thumbnail: null, large: { id: fileId } }), [fileId]);
  return (
    <figure style={{ '--shape': width / height } as CSSProperties}>
      <div className="kit-photo">
        <PicturesFrom pictures={pictures}>
          <Picture key={tries} photo={picture} alt={title === null ? `${kit.name}, all packed` : `${kit.name}: ${title}`} isLarge />
        </PicturesFrom>
        {outlines.length > 0 && (
          <>
            <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
              {outlines.map(({ bag, path }) => (
                <path key={bag} d={path} />
              ))}
            </svg>
            <ul aria-label="Bags on the photo">
              {outlines.map(({ bag, path }, i) => {
                const [across, down] = middleOf(path, photo);
                return (
                  <li key={bag} style={{ '--across': `${across}%`, '--down': `${down}%` } as CSSProperties}>
                    <i aria-hidden="true">{i + 1}</i>
                    <span>{bag}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      <figcaption>
        <span>{title ?? <span className="muted">No title</span>}</span>
        <button type="button" className="btn small" aria-label={title === null ? 'Change the photo' : `Change the photo “${title}”`} onClick={onChange}>
          Change
        </button>
        {outlines.length > 0 && (
          <p className="names" aria-hidden="true">
            {outlines.map(({ bag }, i) => (
              <span key={bag}>
                <i>{i + 1}</i> {bag}
              </span>
            ))}
          </p>
        )}
        {outlines.length === 0 && (
          <p className="muted">{kit.bags.length > 0 ? 'Its bags have no outlines yet. Ask Claude to trace the bags.' : 'No bag is traced on it: the kit has none yet. Add them under Edit, then ask Claude to trace the bags.'}</p>
        )}
      </figcaption>
      <ErrorNote
        message={problem === null ? null : `The photo could not be loaded: ${problem}`}
        onRetry={() => {
          setProblem(null);
          setTries(tries + 1);
        }}
      />
    </figure>
  );
}

function TitleField({ value, onChange }: { value: string; onChange: (title: string) => void }) {
  return (
    <label>
      Title
      <input maxLength={100} placeholder="From the left" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
const given = (title: string): string | null => (title.trim() === '' ? null : title.trim());

function AddPhoto({ busy, action, onSave }: { busy: boolean; action: string; onSave: (file: File, title: string | null) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (file !== null) onSave(file, given(title));
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <label>
        A photo of it all packed
        <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <TitleField value={title} onChange={setTitle} />
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          {action}
        </button>
      </div>
    </form>
  );
}

function ChangePhoto({ photo, busy, onSave, onTakeOff }: { photo: KitPhoto; busy: boolean; onSave: (title: string | null) => void; onTakeOff: () => void }) {
  const [title, setTitle] = useState(photo.title ?? '');
  const [isTakingOff, setIsTakingOff] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    onSave(given(title));
  };
  return (
    <form className="form" onSubmit={save} inert={busy}>
      <TitleField value={title} onChange={setTitle} />
      <div className="opts">
        <button className="btn primary" disabled={busy}>
          Save
        </button>
        <button type="button" className="btn danger" disabled={busy || isTakingOff} onClick={() => setIsTakingOff(true)}>
          Take it off
        </button>
      </div>
      {isTakingOff && (
        <div className="confirm">
          Take the photo off the kit?{photo.outlines.length > 0 && ' The outlines of its bags go with it.'} The file stays in the hub’s files.
          <button type="button" className="btn danger" disabled={busy} onClick={onTakeOff}>
            Yes, take it off
          </button>
          <button type="button" className="btn quiet" onClick={() => setIsTakingOff(false)}>
            Keep
          </button>
        </div>
      )}
    </form>
  );
}
