import { useCallback, useState } from 'react';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { captionTripPhoto, changeTrip, changeTripDay, changeTripHead, chooseTripPhotos, leaveOutTripActivity, loadTrip, removeTrip, shareTrip, stopSharingTrip, type Shown, type Trip, type TripChanges, type TripDay, type TripShared } from './api.ts';
import { DayForm, forgetDraft, type DayChange } from './DayForm.tsx';
import { ICONS } from './icons.tsx';
import { PhotoPicker } from './PhotoPicker.tsx';
import { ShareForm } from './ShareForm.tsx';
import { TripForm, type TripWords } from './TripForm.tsx';
import { TripView } from './TripView.tsx';
import { useOver } from '../ui/useOver.ts';
import { withCaption, withDayWords } from './words.ts';

type Over = { what: 'trip' | 'share' } | { what: 'day' | 'photos'; day: TripDay };

/** A trip for its owner (`/trips/<id>`): the page a guest would see, with what the owner writes and chooses. */
export default function TripPage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: trip, error, reload, keep } = useKept<Trip | null>(`trip ${id}`, () => loadTrip(token, id), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close] = useOver<Over>();
  /** Photos chosen for a day while they are saved, and after that failed. */
  const [choice, setChoice] = useState<{ day: TripDay; ids: string[] } | null>(null);
  const load = useCallback((fileId: string) => downloadFile(token, fileId), [token]);

  /** Makes a change and puts what came back into the trip; whether it worked. */
  const change = async <T,>(action: () => Promise<{ trip?: T | null; userErrors: UserError[] }>, merge: (now: Trip, answer: T | null) => Trip): Promise<boolean> => {
    const answer = await run(action);
    if (!succeeded(answer)) return false;
    keep((now) => now && merge(now, answer?.trip ?? null));
    return true;
  };
  const whole = (now: Trip, answer: Trip | null): Trip => answer ?? now;
  const turnTo = (next: Over) => {
    setError(null);
    open(next);
  };

  const toTrips = () => (history.state?.from === '/trips' ? history.back() : navigate('/trips'));
  const bar = (
    <nav className="trip-bar" aria-label="Trip">
      <a
        href="/trips"
        className="trip-back"
        onClick={(e) => {
          e.preventDefault();
          toTrips();
        }}
      >
        {ICONS.back} Trips
      </a>
      <span className="spacer" />
      {trip && (
        <>
          <button type="button" className="btn" onClick={() => turnTo({ what: 'share' })}>
            {ICONS.share} {trip.share === null ? 'Share' : 'Shared'}
          </button>
          <button type="button" className="btn" onClick={() => turnTo({ what: 'trip' })}>
            {ICONS.pen} Edit
          </button>
        </>
      )}
    </nav>
  );
  if (!trip) {
    return (
      <main className="trip-none">
        {bar}
        <ErrorNote message={error} onRetry={() => void reload()} />
        {error === null && <p className="muted">{trip === null ? 'There is no such trip.' : 'Putting the trip together… The first time it takes a little longer.'}</p>}
      </main>
    );
  }

  const saveTrip = async (words: TripWords) => {
    const changes: TripChanges = {};
    for (const key of ['name', 'from', 'to', 'timeZone', 'text'] as const) {
      if (words[key].trim() !== (trip[key] ?? '')) changes[key] = words[key].trim();
    }
    const areDaysOthers = changes.from !== undefined || changes.to !== undefined || changes.timeZone !== undefined;
    const isDone =
      Object.keys(changes).length === 0 ||
      (areDaysOthers ? await change(() => changeTrip(token, id, changes), whole) : await change(() => changeTripHead(token, id, changes), (now, head) => ({ ...now, ...head })));
    if (isDone) close();
  };
  const saveDay = async (day: TripDay, { activities, ...words }: DayChange) => {
    let isDone = Object.keys(words).length === 0 || (await change(() => changeTripDay(token, id, day.day, words), (now, answer) => withDayWords(now, answer?.days ?? [])));
    if (isDone) forgetDraft(id, day);
    for (const { id: activityId, leftOut } of activities) isDone &&= await change(() => leaveOutTripActivity(token, id, activityId, leftOut), whole);
    if (isDone) close();
  };
  const savePhotos = async (day: TripDay, ids: string[]) => {
    setChoice({ day, ids });
    if (await change(() => chooseTripPhotos(token, id, day.day, ids), whole)) setChoice(null);
  };
  const sharing = (now: Trip, answer: TripShared | null): Trip => ({ ...now, share: answer?.share ?? null });
  const share = (shown: Shown) => change(() => shareTrip(token, id, shown), sharing);
  const stopSharing = async () => {
    if (await change(() => stopSharingTrip(token, id), sharing)) close();
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrip(token, id)))) navigate('/trips');
  };

  return (
    <>
      <TripView
        trip={trip}
        load={load}
        bar={bar}
        tools={{
          saving: busy ? (choice?.day.number ?? null) : null,
          busy,
          problem: over === null && choice === null ? problem : null,
          navigate,
          onEdit: (day) => turnTo({ what: 'day', day }),
          onPick: (day) => turnTo({ what: 'photos', day }),
          onCaption: (photoId, caption) => change(() => captionTripPhoto(token, id, photoId, caption), (now) => withCaption(now, photoId, caption)),
          onCover: (photoId) => change(() => changeTripHead(token, id, { coverPhotoId: photoId }), (now, head) => ({ ...now, ...head })),
        }}
      />
      {choice !== null && problem !== null && !busy && (
        <div className="trip-problem">
          <ErrorNote message={`The photos of day ${choice.day.number} are not saved: ${problem}`} onRetry={() => void savePhotos(choice.day, choice.ids)} />
        </div>
      )}
      {over?.what === 'trip' && (
        <Sheet title="Edit the trip" onClose={close}>
          <TripForm first={{ ...trip, text: trip.text ?? '' }} hasText busy={busy} action="Save" onSave={(words) => void saveTrip(words)}>
            <Removal busy={busy} onRemove={() => void remove()} />
          </TripForm>
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'share' && (
        <Sheet title="Share the trip" onClose={close}>
          <ShareForm name={trip.name} share={trip.share} busy={busy} onShare={(shown) => void share(shown)} onStop={() => void stopSharing()} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'day' && (
        <Sheet title={`Day ${over.day.number}`} onClose={close}>
          <DayForm tripId={id} day={over.day} busy={busy} onSave={(changes) => void saveDay(over.day, changes)} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'photos' && (
        <PhotoPicker
          day={over.day}
          timeZone={trip.timeZone}
          token={token}
          onSessionExpired={onSessionExpired}
          onDone={(ids) => {
            close();
            if (ids !== null) void savePhotos(over.day, ids);
          }}
        />
      )}
    </>
  );
}

function Removal({ busy, onRemove }: { busy: boolean; onRemove: () => void }) {
  const [isAsked, setIsAsked] = useState(false);
  if (!isAsked) {
    return (
      <button type="button" className="btn danger" onClick={() => setIsAsked(true)}>
        Remove…
      </button>
    );
  }
  return (
    <div className="confirm">
      Remove the trip and everything written here? Activities and photos stay.
      <button type="button" className="btn danger" disabled={busy} onClick={onRemove}>
        Remove
      </button>
      <button type="button" className="btn" onClick={() => setIsAsked(false)}>
        Keep
      </button>
    </div>
  );
}
