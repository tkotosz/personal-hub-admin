import { TrailView } from '@tkotosz/adventure-kit/trail';
import { ICONS, useOver } from '@tkotosz/adventure-kit/ui';
import { useRef, useState } from 'react';
import { ADVENTURES, BackToAdventures } from '../adventures/Back.tsx';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import { loadOriginal } from '../photos/original.ts';
import { loadVideo } from '../photos/video.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteButton, SiteForm } from '../site/SiteForm.tsx';
import { useSite } from '../site/useSite.ts';
import { choosingMain } from '../trips/mainPhoto.ts';
import { usePassed } from '../trips/passed.ts';
import { PassedProblem, PhotoPicker } from '../trips/PhotoPicker.tsx';
import { Removal } from '../trips/Removal.tsx';
import '../trips/trip.css';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useSaver } from '../ui/useSaver.ts';
import { useApi } from '../useApi.ts';
import { answerTrailActivity, changeTrail, chooseOutingMainPhoto, chooseTrailPhotos, drawTrail, loadTrail, noteTrailOuting, removeTrail, type Trail, type TrailChanges, type TrailOuting } from './api.ts';
import { Asked, Others, type AskedTools } from './Asked.tsx';
import { forgetNote, OutingForm } from './OutingForm.tsx';
import { outingTools } from './outingTools.tsx';
import { Planned } from './Planned.tsx';
import './trail.css';
import { putLine, TrailForm } from './TrailForm.tsx';
import { photosShown, withDone, withMainPhoto } from './words.ts';

type Over = { what: 'trail' | 'site' } | { what: 'outing' | 'photos'; outing: TrailOuting };

/** A trail for its owner (`/trails/<id>`): how far it is, and what the owner says about it. */
export default function TrailPage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: trail, error, reload, keep } = useKept<Trail | null>(`trail ${id}`, () => loadTrail(token, id), onSessionExpired);
  const own = useApi(onSessionExpired);
  const { error: problem, setError, run, succeeded } = own;
  /** The photos chosen for an outing, by its activity. */
  const photos = useSaver<{ outing: TrailOuting; ids: string[] }>(onSessionExpired, async (activityId, { ids }) => {
    const answer = await chooseTrailPhotos(token, id, activityId, ids);
    if (answer.trail !== null) keep((now) => now && { ...now, ...answer.trail });
    return answer.userErrors;
  });
  const busy = own.busy || photos.saving !== null;
  const passed = usePassed(token, onSessionExpired);
  const picked = useRef<string[] | null>(null);
  const keepPicked = (outing: TrailOuting) => {
    if (picked.current === null) return;
    photos.keep(outing.activity.id, { outing, ids: picked.current });
    picked.current = null;
  };
  const [over, open, close, isOpen] = useOver<Over>((closed) => {
    if (closed.what === 'photos') keepPicked(closed.outing);
  });
  const closeWhenOpen = (from: Over | null) => from !== null && isOpen(from) && close();
  /** An answer while the trail is measured with it, and after that failed. */
  const [given, setGiven] = useState<{ activityId: string; isPart: boolean } | null>(null);
  const pictures = usePictures((fileId) => downloadFile(token, fileId), (photoId, signal) => loadOriginal(token, photoId, signal), (photoId, ...how) => loadVideo(token, photoId, ...how));
  const site = useSite({ token, id, api: own, keep, reload, error });

  /** Makes a change and puts what came back into the trail; whether it worked. */
  const change = async <T,>(action: () => Promise<{ trail: T | null; userErrors: UserError[] }>, merge: (now: Trail, answer: T) => Trail = (now, answer) => ({ ...now, ...answer })): Promise<boolean> => {
    const answer = await run(action);
    if (!succeeded(answer)) return false;
    const changed = answer?.trail ?? null;
    if (changed !== null) keep((now) => now && merge(now, changed));
    return true;
  };
  const turnTo = (next: Over) => {
    setError(null);
    setGiven(null);
    open(next);
  };

  const bar = (
    <nav className="trip-bar" aria-label="Trail">
      <BackToAdventures navigate={navigate} />
      <span className="spacer" />
      {trail && (
        <>
          <SiteButton isOn={trail.site !== null} onClick={() => turnTo({ what: 'site' })} />
          <button type="button" className="btn" onClick={() => turnTo({ what: 'trail' })}>
            {ICONS.pen} Edit
          </button>
        </>
      )}
    </nav>
  );
  if (!trail) {
    return (
      <main className="trip-none">
        {bar}
        <ErrorNote message={error} onRetry={() => void reload()} />
        {error === null && <p className="muted">{trail === null ? 'There is no such trail.' : 'Measuring the trail…'}</p>}
      </main>
    );
  }

  const saveTrail = async (changes: TrailChanges, file: File | null) => {
    const from = over;
    if (Object.keys(changes).length > 0 && !(await change(() => changeTrail(token, id, changes)))) return;
    if (file !== null && !(await change<Trail>(async () => drawTrail(token, id, await putLine(token, file)), (_, drawn) => drawn))) return;
    closeWhenOpen(from);
  };
  const answer = async (activityId: string, isPart: boolean) => {
    setGiven({ activityId, isPart });
    const isDone = await change(() => answerTrailActivity(token, id, activityId, isPart), withDone);
    if (isDone) setGiven(null);
    return isDone;
  };
  /** From the page itself. The row with the button is gone afterwards: the focus goes to the next question. */
  const answerHere = async (activityId: string, isPart: boolean) => {
    if (!(await answer(activityId, isPart))) return;
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('.trail-asked li > button')?.focus({ preventScroll: true });
    });
  };
  const takeOut = async (outing: TrailOuting) => {
    const from = over;
    if (await answer(outing.activity.id, false)) closeWhenOpen(from);
  };
  const saveNote = async (outing: TrailOuting, note: string) => {
    const from = over;
    if (note !== (outing.note ?? '') && !(await change(() => noteTrailOuting(token, id, outing.activity.id, note)))) return;
    forgetNote(id, outing);
    closeWhenOpen(from);
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrail(token, id)))) navigate(ADVENTURES);
  };

  const asking: AskedTools = { busy, answering: own.busy ? (given?.activityId ?? null) : null, onAnswer: (activityId, isPart) => void answerHere(activityId, isPart) };

  return (
    <>
      <TrailView
        trail={trail}
        pictures={pictures}
        bar={bar}
        planned={{ stages: trail.planned.flatMap((outing) => outing.stages), part: <Planned outings={trail.planned} navigate={navigate} /> }}
        tools={{
          ...outingTools({
            busy,
            saving: photos.saving,
            navigate,
            onEdit: (outing) => turnTo({ what: 'outing', outing }),
            onPick: (outing) => turnTo({ what: 'photos', outing }),
          }),
          asked: {
            routes: trail.asked,
            likely: (showing) => <Asked asked={trail.asked.filter((a) => a.isLikely)} tools={asking} {...showing} />,
            others: (showing) => <Others asked={trail.asked.filter((a) => !a.isLikely)} declined={trail.declined} timeZone={trail.timeZone} tools={asking} {...showing} />,
          },
          busy,
          problem: over === null ? problem : null,
          onCaption: null,
          onCover: (photoId) => {
            setGiven(null);
            return change(() => changeTrail(token, id, { coverPhotoId: photoId }));
          },
          onMain: (photoId, isMain) => {
            setGiven(null);
            const { activity } = trail.outings.find((o) => o.photos.some((p) => p.photo.id === photoId))!;
            const chosen = isMain ? photoId : null;
            return change(
              () => choosingMain('outing', chosen, () => chooseOutingMainPhoto(token, id, activity.id, chosen), (answer) => answer.trail?.outings.find((o) => o.activity.id === activity.id)?.mainPhotoId, reload),
              (now) => withMainPhoto(now, activity.id, chosen),
            );
          },
        }}
      />
      <div className="trip-problem">
        <ErrorNote message={over === null ? problem : null} onRetry={given === null ? undefined : () => void answerHere(given.activityId, given.isPart)} />
        {over === null && <PassedProblem passed={passed} />}
        {[...photos.failed].map(([key, { value, problem: why }]) => (
          <ErrorNote key={key} message={`The photos of ${value.outing.activity.name} are not saved: ${why}`} onRetry={() => photos.keep(key, value)} />
        ))}
        <ErrorNote message={over?.what === 'site' ? null : site.problem} onRetry={site.retry} />
      </div>
      {over?.what === 'trail' && (
        <Sheet title="Edit the trail" onClose={close}>
          <TrailForm trail={trail} busy={busy} onSave={(changes, file) => void saveTrail(changes, file)}>
            <Removal what="trail" busy={busy} onRemove={() => void remove()} />
          </TrailForm>
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'site' && (
        <Sheet title={trail.site === null ? 'Show on my site' : 'On my site'} onClose={close}>
          <SiteForm what="trail" of={trail} busy={busy} isPending={site.isPending} onShow={(choice) => site.show(choice, photosShown(trail))} onTakeOff={() => void site.takeOff()} />
          <ErrorNote message={problem} />
          <ErrorNote message={site.problem} onRetry={site.retry} />
        </Sheet>
      )}
      {over?.what === 'outing' && (
        <Sheet title={over.outing.activity.name} onClose={close}>
          <OutingForm
            trailId={id}
            outing={over.outing}
            busy={busy}
            onSave={(note) => void saveNote(over.outing, note)}
            onTakeOut={() => void takeOut(over.outing)}
          />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'photos' && (
        <PhotoPicker
          of={photosOf(over.outing, trail.timeZone, photos.unsaved(over.outing.activity.id)?.ids)}
          token={token}
          passed={passed}
          onSessionExpired={onSessionExpired}
          onPick={(ids) => {
            picked.current = ids;
          }}
          onKeep={() => keepPicked(over.outing)}
          next={null}
          onClose={close}
        />
      )}
    </>
  );
}

/** From its start to its end, as the service counts them. */
function photosOf({ activity, photos, arePhotosChosen, photoCount }: TrailOuting, timeZone: string, unsaved: string[] | undefined) {
  const endsAt = new Date(Date.parse(activity.startedAt) + (activity.durationSeconds + 1) * 1000).toISOString();
  return { key: activity.id, title: `Photos of ${activity.name}`, name: activity.name, what: 'outing' as const, startsAt: activity.startedAt, endsAt, timeZone, chosen: unsaved ?? photos.map((p) => p.photo.id), isChosen: arePhotosChosen, count: photoCount };
}
