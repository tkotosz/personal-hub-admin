import { useState, type FormEvent } from 'react';
import type { UserError } from '../api.ts';
import { when } from '../ui/format.ts';
import { ErrorNote, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { changeSpot, removeSpot, type Spot, type SpotReference } from './api.ts';
import { KIND_KEYS, KINDS } from './kinds.ts';
import { aboutSpot, changesOf, googleMapsLink, referenceLabel, siteName, webAddress } from './spots.ts';
import { SpotSign } from './SpotSign.tsx';

type Props = {
  /** Undefined when there is none with the address's id. */
  spot: Spot | undefined;
  token: string;
  onSessionExpired: () => void;
  onClose: () => void;
  /** Reads the spots again. */
  onChanged: () => Promise<unknown>;
  onRemoved: (name: string) => void;
};

/** A spot's card: what it is, the videos it was seen in, the way there, and what the owner changes about it. */
export function SpotSheet({ spot, token, onSessionExpired, onClose, onChanged, onRemoved }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [doing, setDoing] = useState<'edit' | 'remove' | null>(null);
  if (spot === undefined) {
    return (
      <Sheet title="Place" onClose={onClose}>
        <p className="muted">This place is not in the hub.</p>
      </Sheet>
    );
  }
  const turnTo = (next: typeof doing) => {
    setError(null);
    setDoing(next);
  };
  const change = async (action: () => Promise<{ userErrors: UserError[] }>) => {
    const result = await run(async () => {
      const answer = await action();
      if (answer.userErrors.length === 0) await onChanged();
      return answer;
    });
    if (succeeded(result)) setDoing(null);
  };

  if (doing === 'edit') {
    return (
      <Sheet title={`Edit ${spot.name}`} onClose={() => turnTo(null)}>
        <EditForm
          spot={spot}
          busy={busy}
          onSave={(form) => {
            const changes = changesOf(spot, form);
            if (changes === null) turnTo(null);
            else void change(() => changeSpot(token, spot.id, changes));
          }}
        />
        <ErrorNote message={error} />
      </Sheet>
    );
  }
  return (
    <Sheet title={spot.name} onClose={onClose}>
      <p className="spot-about">
        <SpotSign kind={spot.kind} been={spot.been} /> {aboutSpot(spot)} {spot.been && <Pill tone="ok">been</Pill>}
      </p>
      {spot.note !== null && <p className="prose">{spot.note}</p>}
      {spot.references.length > 0 && (
        <div className="rows" role="region" aria-label="Links">
          {spot.references.map((r) => (
            <Reference key={r.id} reference={r} />
          ))}
        </div>
      )}
      <div className="opts spot-actions">
        <button className={spot.been ? 'btn' : 'btn primary'} disabled={busy} onClick={() => void change(() => changeSpot(token, spot.id, { been: !spot.been }))}>
          {spot.been ? 'Still to visit' : "I've been here"}
        </button>
        <a className="btn" href={googleMapsLink(spot)} target="_blank" rel="noopener noreferrer">
          Open in Google Maps ↗
        </a>
        <button className="btn" disabled={busy} onClick={() => turnTo('edit')}>
          Edit
        </button>
        <button className="btn danger" disabled={busy} onClick={() => turnTo('remove')}>
          Remove
        </button>
      </div>
      {doing === 'remove' && (
        <div className="confirm" role="alert">
          Remove this place and its links for good?
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              void run(() => removeSpot(token, spot.id)).then((result) => {
                if (succeeded(result)) onRemoved(spot.name);
              })
            }
          >
            Really remove
          </button>
          <button className="btn quiet" onClick={() => turnTo(null)}>
            Keep
          </button>
        </div>
      )}
      <ErrorNote message={error} />
    </Sheet>
  );
}

/** A video or a page about the place; it opens in a new tab. An address that is not of the web stays a text. */
function Reference({ reference }: { reference: SpotReference }) {
  const address = webAddress(reference.url);
  const label = referenceLabel(reference);
  const site = siteName(reference.site);
  const content = (
    <>
      <div className="t wrap">
        <b>{label}</b>
        <span>
          {label !== site && `${site} · `}added {when(reference.addedAt)}
        </span>
      </div>
      {address !== null && <div className="end">↗</div>}
    </>
  );
  if (address === null) return <div className="r">{content}</div>;
  return (
    <a className="r link" href={address} target="_blank" rel="noopener noreferrer">
      {content}
    </a>
  );
}

function EditForm({ spot, busy, onSave }: { spot: Spot; busy: boolean; onSave: (form: Parameters<typeof changesOf>[1]) => void }) {
  const [name, setName] = useState(spot.name);
  const [kind, setKind] = useState(spot.kind);
  const [note, setNote] = useState(spot.note ?? '');
  const [removed, setRemoved] = useState<string[]>([]);
  return (
    <form
      className="form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSave({ name, kind, note, removed });
      }}
    >
      <label>
        Name
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Kind
        <select value={kind} onChange={(e) => setKind(KIND_KEYS.find((k) => k === e.target.value) ?? kind)}>
          {KIND_KEYS.map((k) => (
            <option key={k} value={k}>
              {KINDS[k].label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Note
        <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {spot.references.length > 0 && (
        <div className="rows" role="group" aria-label="Links">
          {spot.references.map((r) => {
            const isRemoved = removed.includes(r.id);
            return (
              <div key={r.id} className="r">
                <div className={isRemoved ? 't wrap taken' : 't wrap'}>
                  <b>{referenceLabel(r)}</b>
                </div>
                <button
                  type="button"
                  className="btn"
                  aria-label={`${isRemoved ? 'Keep' : 'Take away'}: ${referenceLabel(r)}`}
                  onClick={() => setRemoved(isRemoved ? removed.filter((id) => id !== r.id) : [...removed, r.id])}
                >
                  {isRemoved ? 'Keep' : 'Take away'}
                </button>
              </div>
            );
          })}
        </div>
      )}
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}
