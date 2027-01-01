import { TripView } from '@tkotosz/adventure-kit/trip';
import { ICONS, useOver } from '@tkotosz/adventure-kit/ui';
import { useMemo, useRef } from 'react';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import { loadOriginal } from '../photos/original.ts';
import { loadVideo } from '../photos/video.ts';
import type { TripPlan } from '../plans/api.ts';
import { trailAddress } from '../plans/trip/OnTrail.tsx';
import { asChosen, routeText } from '../plans/trip/words.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteButton, SiteForm } from '../site/SiteForm.tsx';
import { useSite } from '../site/useSite.ts';
import type { DoneOuting } from '../trails/api.ts';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useSaver } from '../ui/useSaver.ts';
import { useApi } from '../useApi.ts';
import { captionTripPhoto, changeTrip, changeTripDay, changeTripHead, chooseMainPhoto, chooseTripPhotos, leaveOutTripActivity, loadTrip, removeTrip, shareTrip, stopSharingTrip, type Shown, type Trip, type TripChanges, type TripDay, type TripShared } from './api.ts';
import { ADVENTURES, BackToAdventures } from '../adventures/Back.tsx';
import { dayTools } from './dayTools.tsx';
import { DayForm, forgetDraft, type DayChange } from './DayForm.tsx';
import { choosingMain } from './mainPhoto.ts';
import { usePassed } from './passed.ts';
import { PassedProblem, PhotoPicker } from './PhotoPicker.tsx';
import { Removal } from './Removal.tsx';
import { ShareForm } from './ShareForm.tsx';
import './trip.css';
import { TripForm, type TripWords } from './TripForm.tsx';
import { isOnTrail, photosShown, withCaption, withDays } from './words.ts';

type Over = { what: 'trip' | 'share' | 'site' } | { what: 'day' | 'photos'; day: TripDay };

/**
 * A trip that is over for its owner (`/trips/<id>`): the page a guest would see, with what the owner writes and chooses. `plan` is what was
 * planned for it, null when nothing was: it stands beside what was done. `outings`: what of it is part of the plan's trail, which has
 * the photos and notes of that. `onChanged`: its name or its days are others, which the plan has, too.
 */
export default function TripPage({ token, id, plan, outings, onChanged, navigate, onSessionExpired }: PageProps & { id: string; plan: TripPlan | null; outings: DoneOuting[]; onChanged: () => void }) {
  const { value: trip, error, reload, keep } = useKept<Trip | null>(`trip ${id}`, () => loadTrip(token, id), onSessionExpired);
  const own = useApi(onSessionExpired);
  const { error: problem, setError, run, succeeded } = own;
  /** The photos chosen for a day, by the day. */
  const photos = useSaver<{ day: TripDay; ids: string[] }>(onSessionExpired, async (_, { day, ids }) => {
    const answer = await chooseTripPhotos(token, id, day.day, ids);
    if (answer.trip != null) keep(() => answer.trip!);
    return answer.userErrors;
  });
  const busy = own.busy || photos.saving !== null;
  const passed = usePassed(token, onSessionExpired);
  const picked = useRef<string[] | null>(null);
  const keepPicked = (day: TripDay) => {
    if (picked.current === null) return;
    photos.keep(day.day, { day, ids: picked.current });
    picked.current = null;
  };
  const [over, open, close, isOpen, turn] = useOver<Over>((closed) => {
    if (closed.what === 'photos') keepPicked(closed.day);
  });
  const closeWhenOpen = (from: Over | null) => from !== null && isOpen(from) && close();
  const plannedLines = useMemo(() => (plan?.days ?? []).map((day) => asChosen(day).route?.line ?? '').filter((line) => line !== ''), [plan]);
  const address = `/trips/${encodeURIComponent(id)}`;
  /** What was planned for a day: how far and how high, else its title. */
  const plannedFor = ({ number }: TripDay) => {
    const day = plan?.days.find((one) => one.number === number);
    if (day === undefined || day.version === 0) return null;
    const { route, title } = asChosen(day);
    return { text: (route && routeText(route)) || (title ?? 'see the plan'), to: `${address}/day/${number}` };
  };
  const trail = plan?.head.trail ?? null;
  const trailOf = (day: TripDay) => (trail !== null && isOnTrail(day, outings) ? { name: trail.name, to: trailAddress(trail) } : null);
  const pictures = usePictures((fileId) => downloadFile(token, fileId), (photoId, signal) => loadOriginal(token, photoId, signal), (photoId, ...how) => loadVideo(token, photoId, ...how));
  const site = useSite({ token, id, api: own, keep, reload, error });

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

  const bar = (
    <nav className="trip-bar" aria-label="Trip">
      <BackToAdventures navigate={navigate} />
      <span className="spacer" />
      {trip && (
        <>
          {plan !== null && (
            <Link className="btn" to={`${address}?view=plan`} navigate={navigate}>
              The plan
            </Link>
          )}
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
    if (!isDone) return;
    if (areDaysOthers || changes.name !== undefined) onChanged();
    closeWhenOpen(from);
  };
  const saveDay = async (day: TripDay, { activities, ...words }: DayChange) => {
    const from = over;
    let isDone = Object.keys(words).length === 0 || (await change(() => changeTripDay(token, id, day.day, words), (now, answer) => withDays(now, answer?.days ?? [])));
    if (isDone) forgetDraft(id, day);
    for (const { id: activityId, leftOut } of activities) isDone &&= await change(() => leaveOutTripActivity(token, id, activityId, leftOut), whole);
    if (isDone) closeWhenOpen(from);
  };
  const sharing = (now: Trip, answer: TripShared | null): Trip => ({ ...now, share: answer?.share ?? null });
  const share = (shown: Shown) => change(() => shareTrip(token, id, shown), sharing);
  const stopSharing = async () => {
    const from = over;
    if (await change(() => stopSharingTrip(token, id), sharing)) closeWhenOpen(from);
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrip(token, id)))) navigate(ADVENTURES);
  };

  const nextDay = (over?.what === 'photos' && trip.days.find((day) => day.number > over.day.number && day.photoCount > 0)) || null;

  return (
    <>
      <TripView
        trip={trip}
        pictures={pictures}
        bar={bar}
        planned={plannedLines}
        tools={{
          busy,
          problem: over === null ? problem : null,
          ...dayTools({
            saving: photos.saving,
            navigate,
            planned: plannedFor,
            trail: trailOf,
            onEdit: (day) => turnTo({ what: 'day', day }),
            onPick: (day) => turnTo({ what: 'photos', day }),
          }),
          onCaption: (photoId, caption) => change(() => captionTripPhoto(token, id, photoId, caption), (now) => withCaption(now, photoId, caption)),
          onCover: (photoId) => change(() => changeTripHead(token, id, { coverPhotoId: photoId }), (now, head) => ({ ...now, ...head })),
          onMain: (photoId, isMain) => {
            const { day } = trip.days.find((d) => d.photos.some((p) => p.id === photoId))!;
            const chosen = isMain ? photoId : null;
            return change(
              () => choosingMain('day', chosen, () => chooseMainPhoto(token, id, day, chosen), (answer) => answer.trip?.days.find((d) => d.day === day)?.mainPhotoId, reload),
              (now) => withDays(now, [{ day, mainPhotoId: chosen }]),
            );
          },
        }}
      />
      <div className="trip-problem">
        <ErrorNote message={over === null ? problem : null} />
        {over === null && <PassedProblem passed={passed} />}
        {[...photos.failed].map(([key, { value, problem: why }]) => (
          <ErrorNote key={key} message={`The photos of day ${value.day.number} are not saved: ${why}`} onRetry={() => photos.keep(key, value)} />
        ))}
        <ErrorNote message={over?.what === 'site' ? null : site.problem} onRetry={site.retry} />
      </div>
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
          <ShareForm name={trip.name} share={trip.share} hasPlan={plan !== null} busy={busy} onShare={(shown) => void share(shown)} onStop={() => void stopSharing()} />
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
          of={{ key: `${id}.${over.day.day}`, title: `Photos of day ${over.day.number}`, name: `day ${over.day.number}`, what: 'day', startsAt: over.day.startsAt, endsAt: over.day.endsAt, timeZone: trip.timeZone, chosen: photos.unsaved(over.day.day)?.ids ?? over.day.photos.map((p) => p.id), isChosen: over.day.arePhotosChosen, count: over.day.photoCount }}
          token={token}
          passed={passed}
          onSessionExpired={onSessionExpired}
          onPick={(ids) => {
            picked.current = ids;
          }}
          onKeep={() => keepPicked(over.day)}
          next={nextDay && { name: `day ${nextDay.number}`, go: () => turn({ what: 'photos', day: nextDay }) }}
          onClose={close}
        />
      )}
    </>
  );
}
