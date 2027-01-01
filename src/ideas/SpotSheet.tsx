import { decoded } from '@tkotosz/adventure-kit/map';
import { webAddress, WithLinks } from '@tkotosz/adventure-kit/ui';
import { when } from '@tkotosz/adventure-kit/words';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { UserError } from '../api.ts';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, Pill, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { changeSpot, removeSpot, removeSpotRoute, setSpotRoute, type Spot, type SpotReference } from './api.ts';
import { encodedLines, gpxFileName, gpxOf } from './gpx.ts';
import { KIND_KEYS, KINDS } from './kinds.ts';
import { neighborsOf, type Neighbor } from './near.ts';
import { aboutSpot, changesOf, googleMapsLink, referenceLabel, siteName, USUALLY_WITHIN } from './spots.ts';
import { SpotSign } from './SpotSign.tsx';
import { useNear } from './useNear.ts';

type Props = {
  /** Undefined when there is none with the address's id. */
  spot: Spot | undefined;
  /** Every one, to say what is near this one. */
  spots: Spot[];
  token: string;
  onSessionExpired: () => void;
  onClose: () => void;
  /** Reads the spots again. */
  onChanged: () => Promise<unknown>;
  onRemoved: (name: string) => void;
  /** The address of another one's card, and the way there. */
  addressOf: (id: string) => string;
  onOpen: (address: string) => void;
  /** Makes a trip of it. */
  onPlan: (spot: Spot) => void;
  /** Shows this one and those near it on the map. */
  onShowNear: () => void;
};

/** A GPX file is text: one larger than this is something else, and reading it would only fill the phone. */
const LARGEST_FILE = 60_000_000;
async function linesIn(file: File): Promise<string[]> {
  const lines = file.size > LARGEST_FILE ? [] : encodedLines(await file.text());
  if (lines.length === 0) throw new Error('No line was found in this file. It has to be a GPX file with a track or a route.');
  return lines;
}

function downloadGpx({ name, route }: Spot): void {
  if (route === null) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([gpxOf(name, route.lines.map(decoded))], { type: 'application/gpx+xml' }));
  a.download = gpxFileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** A spot's card: what it is, the videos it was seen in, what is near it, the way there, and what the owner changes about it. */
export function SpotSheet({ spot, spots, token, onSessionExpired, onClose, onChanged, onRemoved, addressOf, onOpen, onPlan, onShowNear }: Props) {
  const { busy, error, setError, run, succeeded } = useApi(onSessionExpired);
  const [doing, setDoing] = useState<'edit' | 'remove' | null>(null);
  const around = useNear(token, spot?.id ?? null, USUALLY_WITHIN, onSessionExpired);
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
  const change = async (action: () => Promise<{ userErrors: UserError[] }>): Promise<boolean> => {
    const result = await run(async () => {
      const answer = await action();
      if (answer.userErrors.length === 0) await onChanged();
      return answer;
    });
    return succeeded(result);
  };
  const save = async (action: () => Promise<{ userErrors: UserError[] }>) => {
    if (await change(action)) setDoing(null);
  };
  const changeRoute = async (action: () => Promise<{ userErrors: UserError[] }>) => {
    const isDone = await change(action);
    // from another line other places are near
    if (isDone) void around.reload();
    return isDone;
  };
  const readRoute = (file: File) => changeRoute(async () => setSpotRoute(token, spot.id, await linesIn(file)));

  if (doing === 'edit') {
    return (
      <Sheet title={`Edit ${spot.name}`} onClose={() => turnTo(null)}>
        <EditForm
          spot={spot}
          busy={busy}
          onSave={(form) => {
            const changes = changesOf(spot, form);
            if (changes === null) turnTo(null);
            else void save(() => changeSpot(token, spot.id, changes));
          }}
        >
          {spot.route !== null && <EditRoute busy={busy} onFile={readRoute} onRemove={() => changeRoute(() => removeSpotRoute(token, spot.id))} />}
        </EditForm>
        <ErrorNote message={error} />
      </Sheet>
    );
  }
  return (
    <Sheet title={spot.name} onClose={onClose}>
      <p className="spot-about">
        <SpotSign kind={spot.kind} been={spot.been} /> {aboutSpot(spot)} {spot.been && <Pill tone="ok">been</Pill>}
      </p>
      {spot.route?.isExact === false && <p className="muted">The line is only rough, straight from place to place: the way itself is longer.</p>}
      {spot.note !== null && (
        <p className="prose spot-note">
          <WithLinks text={spot.note} />
        </p>
      )}
      {spot.references.length > 0 && (
        <div className="rows" role="region" aria-label="Links">
          {spot.references.map((r) => (
            <Reference key={r.id} reference={r} />
          ))}
        </div>
      )}
      <NearThis
        neighbors={around.near && neighborsOf(spot, around.near, spots)}
        hasRoute={spot.route !== null}
        error={around.error}
        onRetry={() => void around.reload()}
        addressOf={addressOf}
        onOpen={onOpen}
        onShow={onShowNear}
      />
      <div className="opts spot-actions">
        <button className={spot.been ? 'btn' : 'btn primary'} disabled={busy} onClick={() => onPlan(spot)}>
          Plan it
        </button>
        <button className="btn" aria-pressed={spot.isStarred} disabled={busy} onClick={() => void save(() => changeSpot(token, spot.id, { isStarred: !spot.isStarred }))}>
          <span className={spot.isStarred ? 'spot-star on' : 'spot-star'} aria-hidden="true">
            {spot.isStarred ? '★' : '☆'}
          </span>{' '}
          Someday
        </button>
        <button className="btn" disabled={busy} onClick={() => void save(() => changeSpot(token, spot.id, { been: !spot.been }))}>
          {spot.been ? 'Still to visit' : "I've been here"}
        </button>
        <a className="btn" href={googleMapsLink(spot)} target="_blank" rel="noopener noreferrer">
          Open in Google Maps ↗
        </a>
        {spot.route?.isExact ? (
          <button className="btn" onClick={() => downloadGpx(spot)}>
            Download GPX
          </button>
        ) : (
          <GpxFile label="Add a GPX file" busy={busy} onFile={readRoute} />
        )}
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

/** How many are listed before "Show all". */
const FEW = 3;

/** What is near the spot, the nearest first. Nothing at all for a place that has nothing near. */
function NearThis({ neighbors, hasRoute, error, onRetry, addressOf, onOpen, onShow }: {
  /** Undefined until it is known. */
  neighbors: Neighbor[] | undefined;
  hasRoute: boolean;
  error: string | null;
  onRetry: () => void;
  addressOf: (id: string) => string;
  onOpen: (address: string) => void;
  onShow: () => void;
}) {
  const [isWhole, setIsWhole] = useState(false);
  const several = neighbors ?? [];
  if (!hasRoute && several.length === 0 && error === null) return null;
  return (
    <section aria-label="Near this">
      <div className="spot-near-head">
        <h3>Near this</h3>
        {(hasRoute || several.length > 0) && (
          <button className="btn" onClick={onShow}>
            Show on map
          </button>
        )}
      </div>
      {neighbors === undefined && error === null && <p className="muted empty">Loading…</p>}
      {neighbors?.length === 0 && <p className="muted empty">Nothing else within {USUALLY_WITHIN} km.</p>}
      <ErrorNote message={error} onRetry={onRetry} />
      {several.length > 0 && (
        <div className="rows">
          {(isWhole ? several : several.slice(0, FEW)).map(({ spot, text }) => (
            <Link key={spot.id} className={spot.been ? 'r link been' : 'r link'} to={addressOf(spot.id)} navigate={onOpen}>
              <SpotSign kind={spot.kind} been={spot.been} />
              <div className="t wrap">
                <b>{spot.name}</b>
                <span>{text}</span>
              </div>
              {spot.been && (
                <div className="end">
                  <Pill tone="ok">been</Pill>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
      {!isWhole && several.length > FEW && (
        <button className="btn more" onClick={() => setIsWhole(true)}>
          Show all {several.length}
        </button>
      )}
    </section>
  );
}

/** A button that lets a GPX file be chosen. */
function GpxFile({ label, busy, onFile }: { label: string; busy: boolean; onFile: (file: File) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => picker.current?.click()}>
        {label}
      </button>
      {/* any file may be chosen: Android does not know the type of a GPX file, and would show it gray */}
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="GPX file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // the same one can be chosen again
          e.target.value = '';
          if (file !== undefined) onFile(file);
        }}
      />
    </>
  );
}

/** In the form of a spot with a line: another line in its place, or none. Both happen at once, what is typed stays. */
function EditRoute({ busy, onFile, onRemove }: { busy: boolean; onFile: (file: File) => Promise<boolean>; onRemove: () => Promise<boolean> }) {
  const [isAsking, setIsAsking] = useState(false);
  const [isReplaced, setIsReplaced] = useState(false);
  return (
    <div role="group" aria-label="Line">
      <div className="opts spot-line">
        <GpxFile
          label="Replace the line with a GPX file"
          busy={busy}
          onFile={(file) => {
            setIsAsking(false);
            setIsReplaced(false);
            void onFile(file).then(setIsReplaced);
          }}
        />
        <button type="button" className="btn danger" disabled={busy} onClick={() => setIsAsking(true)}>
          Take the line away
        </button>
      </div>
      {isReplaced && (
        <p className="ok" role="status">
          The line is replaced.
        </p>
      )}
      {isAsking && (
        <div className="confirm" role="alert">
          Take the line away for good?
          <button type="button" className="btn danger" disabled={busy} onClick={() => void onRemove()}>
            Really take away
          </button>
          <button type="button" className="btn quiet" onClick={() => setIsAsking(false)}>
            Keep
          </button>
        </div>
      )}
    </div>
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

function EditForm({ spot, busy, onSave, children }: { spot: Spot; busy: boolean; onSave: (form: Parameters<typeof changesOf>[1]) => void; children?: ReactNode }) {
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
      {children}
      <button className="btn primary" disabled={busy}>
        Save
      </button>
    </form>
  );
}
