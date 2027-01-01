import { TripView } from '@tkotosz/adventure-kit/trip';
import { ICONS, useOver } from '@tkotosz/adventure-kit/ui';
import { useRef, useState } from 'react';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteButton, SiteForm } from '../site/SiteForm.tsx';
import { useSite } from '../site/useSite.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useApi } from '../useApi.ts';
import { captionTripPhoto, changeTrip, changeTripDay, changeTripHead, chooseTripPhotos, leaveOutTripActivity, loadTrip, removeTrip, shareTrip, stopSharingTrip, type Shown, type Trip, type TripChanges, type TripDay, type TripShared } from './api.ts';
import { ADVENTURES, BackToAdventures } from '../adventures/Back.tsx';
import { dayTools } from './dayTools.tsx';
import { DayForm, forgetDraft, type DayChange } from './DayForm.tsx';
import { PhotoPicker } from './PhotoPicker.tsx';
import { Removal } from './Removal.tsx';
import { ShareForm } from './ShareForm.tsx';
import './trip.css';
import { TripForm, type TripWords } from './TripForm.tsx';
import { photosShown, withCaption, withDayWords } from './words.ts';

type Over = { what: 'trip' | 'share' | 'site' } | { what: 'day' | 'photos'; day: TripDay };

/** A trip for its owner (`/trips/<id>`): the page a guest would see, with what the owner writes and chooses. */
export default function TripPage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: trip, error, reload, keep } = useKept<Trip | null>(`trip ${id}`, () => loadTrip(token, id), onSessionExpired);
  const own = useApi(onSessionExpired);
  /** On their own: they are saved behind whatever is done next. */
  const photos = useApi(onSessionExpired);
  const { error: problem, setError, run, succeeded } = own;
  const busy = own.busy || photos.busy;
  const picked = useRef<string[] | null>(null);
  const [over, open, close, isOpen] = useOver<Over>((closed) => {
    if (closed.what === 'photos' && picked.current !== null) void savePhotos(closed.day, picked.current);
  });
  const closeWhenOpen = (from: Over | null) => from !== null && isOpen(from) && close();
  /** Photos chosen for a day while they are saved, and after that failed. */
  const [choice, setChoice] = useState<{ day: TripDay; ids: string[] } | null>(null);
  const pictures = usePictures((fileId) => downloadFile(token, fileId));
  const site = useSite({ token, id, api: own, keep, reload, error });

  /** Makes a change and puts what came back into the trip; whether it worked. */
  const change = async <T,>(action: () => Promise<{ trip?: T | null; userErrors: UserError[] }>, merge: (now: Trip, answer: T | null) => Trip, api = own): Promise<boolean> => {
    const answer = await api.run(action);
    if (!api.succeeded(answer)) return false;
    keep((now) => now && merge(now, answer?.trip ?? null));
    return true;
  };
  const whole = (now: Trip, answer: Trip | null): Trip => answer ?? now;
  const turnTo = (next: Over) => {
    setError(null);
    open(next);
  };

  const bar = (
    <nav className="trip-bar" aria-label="Trip">
      <BackToAdventures navigate={navigate} />
      <span className="spacer" />
      {trip && (
        <>
          <button type="button" className="btn" onClick={() => turnTo({ what: 'share' })}>
            {ICONS.share} {trip.share === null ? 'Share' : 'Shared'}
          </button>
          <SiteButton isOn={trip.site !== null} onClick={() => turnTo({ what: 'site' })} />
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
    const from = over;
    const changes: TripChanges = {};
    for (const key of ['name', 'from', 'to', 'timeZone', 'text'] as const) {
      if (words[key].trim() !== (trip[key] ?? '')) changes[key] = words[key].trim();
    }
    const areDaysOthers = changes.from !== undefined || changes.to !== undefined || changes.timeZone !== undefined;
    const isDone =
      Object.keys(changes).length === 0 ||
      (areDaysOthers ? await change(() => changeTrip(token, id, changes), whole) : await change(() => changeTripHead(token, id, changes), (now, head) => ({ ...now, ...head })));
    if (isDone) closeWhenOpen(from);
  };
  const saveDay = async (day: TripDay, { activities, ...words }: DayChange) => {
    const from = over;
    let isDone = Object.keys(words).length === 0 || (await change(() => changeTripDay(token, id, day.day, words), (now, answer) => withDayWords(now, answer?.days ?? [])));
    if (isDone) forgetDraft(id, day);
    for (const { id: activityId, leftOut } of activities) isDone &&= await change(() => leaveOutTripActivity(token, id, activityId, leftOut), whole);
    if (isDone) closeWhenOpen(from);
  };
  async function savePhotos(day: TripDay, ids: string[]) {
    setChoice({ day, ids });
    if (await change(() => chooseTripPhotos(token, id, day.day, ids), whole, photos)) setChoice(null);
  }
  const sharing = (now: Trip, answer: TripShared | null): Trip => ({ ...now, share: answer?.share ?? null });
  const share = (shown: Shown) => change(() => shareTrip(token, id, shown), sharing);
  const stopSharing = async () => {
    const from = over;
    if (await change(() => stopSharingTrip(token, id), sharing)) closeWhenOpen(from);
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrip(token, id)))) navigate(ADVENTURES);
  };

  return (
    <>
      <TripView
        trip={trip}
        pictures={pictures}
        bar={bar}
        tools={{
          busy,
          problem: over === null ? problem : null,
          ...dayTools({
            saving: photos.busy ? (choice?.day.number ?? null) : null,
            navigate,
            onEdit: (day) => turnTo({ what: 'day', day }),
            onPick: (day) => turnTo({ what: 'photos', day }),
          }),
          onCaption: (photoId, caption) => change(() => captionTripPhoto(token, id, photoId, caption), (now) => withCaption(now, photoId, caption)),
          onCover: (photoId) => change(() => changeTripHead(token, id, { coverPhotoId: photoId }), (now, head) => ({ ...now, ...head })),
        }}
      />
      {choice !== null && photos.error !== null && (
        <div className="trip-problem">
          <ErrorNote message={`The photos of day ${choice.day.number} are not saved: ${photos.error}`} onRetry={() => void savePhotos(choice.day, choice.ids)} />
        </div>
      )}
      {site.problem !== null && over?.what !== 'site' && (
        <div className="trip-problem">
          <ErrorNote message={site.problem} onRetry={site.retry} />
        </div>
      )}
      {over?.what === 'trip' && (
        <Sheet title="Edit the trip" onClose={close}>
          <TripForm first={{ ...trip, text: trip.text ?? '' }} hasText busy={busy} action="Save" onSave={(words) => void saveTrip(words)}>
            <Removal what="trip" busy={busy} onRemove={() => void remove()} />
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
      {over?.what === 'site' && (
        <Sheet title={trip.site === null ? 'Show on my site' : 'On my site'} onClose={close}>
          <SiteForm what="trip" of={trip} busy={busy} isPending={site.isPending} onShow={(choice) => site.show(choice, photosShown(trip))} onTakeOff={() => void site.takeOff()} />
          <ErrorNote message={problem} />
          <ErrorNote message={site.problem} onRetry={site.retry} />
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
          of={{ title: `Photos of day ${over.day.number}`, what: 'day', startsAt: over.day.startsAt, endsAt: over.day.endsAt, timeZone: trip.timeZone, chosen: over.day.photos.map((p) => p.id), count: over.day.photoCount }}
          token={token}
          onSessionExpired={onSessionExpired}
          onPick={(ids) => {
            picked.current = ids;
          }}
          onClose={close}
        />
      )}
    </>
  );
}
