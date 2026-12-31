import { useCallback, useState } from 'react';
import { ADVENTURES, BackToAdventures } from '../adventures/Back.tsx';
import type { UserError } from '../api.ts';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ICONS } from '../trips/icons.tsx';
import { PhotoPicker } from '../trips/PhotoPicker.tsx';
import { Removal } from '../trips/Removal.tsx';
import '../trips/trip.css';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useOver } from '../ui/useOver.ts';
import { useApi } from '../useApi.ts';
import { answerTrailActivity, changeTrail, chooseTrailPhotos, drawTrail, loadTrail, noteTrailOuting, removeTrail, type Trail, type TrailChanges, type TrailOuting } from './api.ts';
import { forgetNote, OutingForm } from './OutingForm.tsx';
import './trail.css';
import { putLine, TrailForm } from './TrailForm.tsx';
import { TrailView } from './TrailView.tsx';
import { withDone } from './way.ts';

type Over = { what: 'trail' } | { what: 'outing' | 'photos'; outing: TrailOuting };

/** A trail for its owner (`/trails/<id>`): how far it is, and what the owner says about it. */
export default function TrailPage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: trail, error, reload, keep } = useKept<Trail | null>(`trail ${id}`, () => loadTrail(token, id), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const [over, open, close] = useOver<Over>();
  /** Photos chosen for an outing while they are saved, and after that failed. */
  const [choice, setChoice] = useState<{ outing: TrailOuting; ids: string[] } | null>(null);
  const load = useCallback((fileId: string) => downloadFile(token, fileId), [token]);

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
    open(next);
  };

  const bar = (
    <nav className="trip-bar" aria-label="Trail">
      <BackToAdventures navigate={navigate} />
      <span className="spacer" />
      {trail && (
        <button type="button" className="btn" onClick={() => turnTo({ what: 'trail' })}>
          {ICONS.pen} Edit
        </button>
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
    if (Object.keys(changes).length > 0 && !(await change(() => changeTrail(token, id, changes)))) return;
    if (file !== null && !(await change<Trail>(async () => drawTrail(token, id, await putLine(token, file)), (_, drawn) => drawn))) return;
    close();
  };
  const answer = (activityId: string, isPart: boolean) => change(() => answerTrailActivity(token, id, activityId, isPart), withDone);
  const saveNote = async (outing: TrailOuting, note: string) => {
    if (note !== (outing.note ?? '') && !(await change(() => noteTrailOuting(token, id, outing.activity.id, note)))) return;
    forgetNote(id, outing);
    close();
  };
  const savePhotos = async (outing: TrailOuting, ids: string[]) => {
    setChoice({ outing, ids });
    if (await change(() => chooseTrailPhotos(token, id, outing.activity.id, ids))) setChoice(null);
  };
  const remove = async () => {
    if (succeeded(await run(() => removeTrail(token, id)))) navigate(ADVENTURES);
  };

  return (
    <>
      <TrailView
        trail={trail}
        load={load}
        bar={bar}
        tools={{
          busy,
          problem: over === null && choice === null ? problem : null,
          saving: busy ? (choice?.outing.activity.id ?? null) : null,
          navigate,
          onAnswer: (activityId, isPart) => void answer(activityId, isPart),
          onEdit: (outing) => turnTo({ what: 'outing', outing }),
          onPick: (outing) => turnTo({ what: 'photos', outing }),
          onCaption: null,
          onCover: (photoId) => change(() => changeTrail(token, id, { coverPhotoId: photoId })),
        }}
      />
      {choice !== null && problem !== null && !busy && (
        <div className="trip-problem">
          <ErrorNote message={`The photos of ${choice.outing.activity.name} are not saved: ${problem}`} onRetry={() => void savePhotos(choice.outing, choice.ids)} />
        </div>
      )}
      {over?.what === 'trail' && (
        <Sheet title="Edit the trail" onClose={close}>
          <TrailForm trail={trail} busy={busy} onSave={(changes, file) => void saveTrail(changes, file)}>
            <Removal what="trail" busy={busy} onRemove={() => void remove()} />
          </TrailForm>
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'outing' && (
        <Sheet title={over.outing.activity.name} onClose={close}>
          <OutingForm
            trailId={id}
            outing={over.outing}
            busy={busy}
            onSave={(note) => void saveNote(over.outing, note)}
            onTakeOut={() => void answer(over.outing.activity.id, false).then((isDone) => isDone && close())}
          />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {over?.what === 'photos' && (
        <PhotoPicker
          of={photosOf(over.outing, trail.timeZone)}
          token={token}
          onSessionExpired={onSessionExpired}
          onDone={(ids) => {
            close();
            if (ids !== null) void savePhotos(over.outing, ids);
          }}
        />
      )}
    </>
  );
}

/** From its start to its end, as the service counts them. */
function photosOf({ activity, photos, photoCount }: TrailOuting, timeZone: string) {
  const endsAt = new Date(Date.parse(activity.startedAt) + (activity.durationSeconds + 1) * 1000).toISOString();
  return { title: `Photos of ${activity.name}`, what: 'outing' as const, startsAt: activity.startedAt, endsAt, timeZone, chosen: photos.map((p) => p.photo.id), count: photoCount };
}
