import { LakeView } from '@tkotosz/adventure-kit/lakes';
import { useOver } from '@tkotosz/adventure-kit/ui';
import { counted, kilometers, spanOf } from '@tkotosz/adventure-kit/words';
import { useRef } from 'react';
import { BackTo } from '../adventures/Back.tsx';
import { useKept } from '../explore/useKept.ts';
import { changeSpot } from '../ideas/api.ts';
import { useOwnPictures } from '../photos/useOwnPictures.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { SiteButton, SiteForm } from '../site/SiteForm.tsx';
import { useSite } from '../site/useSite.ts';
import { usePassed } from '../trips/passed.ts';
import { PassedProblem, PhotoPicker } from '../trips/PhotoPicker.tsx';
import '../trips/trip.css';
import { shownText } from '../trips/words.ts';
import { ErrorNote, Sheet } from '../ui/parts.tsx';
import { useSaver } from '../ui/useSaver.ts';
import { useApi } from '../useApi.ts';
import { changeLap, chooseLapPhotos, loadLake, type Lake, type Lap, type LeftOutLap } from './api.ts';
import './lakes.css';
import { SpotNotes } from './SpotNotes.tsx';
import { aroundText, LAKES, withPhotos } from './words.ts';

type Over = { what: 'site' } | { what: 'photos'; lap: Lap };

/** A lake with its laps for their owner (`/lakes/<id>`): what was a lap, its photos, and its page on the site. */
export default function LakePage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  const { value: lake, error, reload, keep } = useKept<Lake | null>(`lake ${id}`, () => loadLake(token, id), onSessionExpired);
  const own = useApi(onSessionExpired);
  const { error: problem, setError, run, succeeded } = own;
  /** The photos chosen for a lap, by its id. */
  const photos = useSaver<{ lap: Lap; ids: string[] }>(onSessionExpired, async (lapId, { ids }) => {
    const answer = await chooseLapPhotos(token, id, lapId, ids);
    if (answer.lake !== null) keep((now) => now && withPhotos(now, answer.lake!));
    return answer.userErrors;
  });
  const busy = own.busy || photos.saving !== null;
  const passed = usePassed(token, onSessionExpired);
  const picked = useRef<string[] | null>(null);
  const keepPicked = (lap: Lap) => {
    if (picked.current === null) return;
    photos.keep(lap.id, { lap, ids: picked.current });
    picked.current = null;
  };
  const [over, open, close] = useOver<Over>((closed) => {
    if (closed.what === 'photos') keepPicked(closed.lap);
  });
  const pictures = useOwnPictures(token);
  const site = useSite({ token, id, api: own, keep, reload, error });
  const turnTo = (next: Over) => {
    setError(null);
    open(next);
  };

  const bar = (
    <nav className="trip-bar" aria-label="Lake">
      <BackTo to={LAKES} label="Lakes" navigate={navigate} />
      <span className="spacer" />
      {lake?.hasPage && <SiteButton isOn={lake.site !== null} onClick={() => turnTo({ what: 'site' })} />}
    </nav>
  );
  if (!lake) {
    return (
      <main className="trip-none">
        {bar}
        <ErrorNote message={error} onRetry={() => void reload()} />
        {error === null && <p className="muted">{lake === null ? 'There is no such lake.' : 'Looking through your rides…'}</p>}
      </main>
    );
  }

  const say = async (lapId: string, isLap: boolean) => {
    const answer = await run(() => changeLap(token, id, lapId, isLap));
    if (!succeeded(answer)) return;
    keep((now) => now && { ...now, ...answer?.lake });
    // the button that had the focus is gone
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('.lap-list summary')?.focus({ preventScroll: true });
    });
  };
  const { spot } = lake;
  const markBeen = async (spotId: string) => {
    if (succeeded(await run(() => changeSpot(token, spotId, { been: true })))) keep((now) => now && { ...now, spot: now.spot && { ...now.spot, been: true } });
  };

  return (
    <>
      <LakeView
        lake={lake}
        title={aroundText(lake.name)}
        pictures={pictures}
        bar={bar}
        tools={{
          lapKey: (lap) => lap.id,
          underHead:
            lake.sums.count === 0 ? (
              <SpotNotes spot={spot} />
            ) : (
              spot?.been === false && (
                <p className="lap-been">
                  It is still among the places to visit.
                  <button type="button" className="btn small" disabled={busy} onClick={() => void markBeen(spot.id)}>
                    Mark as been
                  </button>
                </p>
              )
            ),
          underLap: (lap) => (
            <div className="trip-tools">
              {lap.photoCount > 0 && (
                <button type="button" disabled={busy} onClick={() => turnTo({ what: 'photos', lap })}>
                  {photos.saving === lap.id ? 'Saving the photos…' : shownText(lap.photos.length, lap.photoCount)}
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => void say(lap.id, false)}>
                Not a lap
              </button>
              {lap.isOffSite && <span>Not on your site</span>}
            </div>
          ),
          leftOut: <LeftOut laps={lake.leftOut} busy={busy} onLap={(lapId) => void say(lapId, true)} />,
        }}
      />
      <div className="trip-problem">
        <ErrorNote message={over === null ? problem : null} />
        {over === null && <PassedProblem passed={passed} />}
        {[...photos.failed].map(([key, { value, problem: why }]) => (
          <ErrorNote key={key} message={`The photos of ${value.lap.name} are not saved: ${why}`} onRetry={() => photos.keep(key, value)} />
        ))}
        {over?.what !== 'site' && <ErrorNote message={site.problem ?? error} onRetry={site.problem === null ? () => void reload() : site.retry} />}
      </div>
      {over?.what === 'site' && (
        <Sheet title={lake.site === null ? 'Show on my site' : 'On my site'} onClose={close}>
          <SiteForm what="lake" of={lake} busy={busy} isPending={site.isPending} onShow={(choice) => site.show(choice, [])} onTakeOff={() => void site.takeOff()} />
          <ErrorNote message={problem} />
          <ErrorNote message={site.problem} onRetry={site.retry} />
        </Sheet>
      )}
      {over?.what === 'photos' && (
        <PhotoPicker
          of={photosOf(over.lap, lake.timeZone, photos.unsaved(over.lap.id)?.ids)}
          token={token}
          passed={passed}
          onSessionExpired={onSessionExpired}
          onPick={(ids) => {
            picked.current = ids;
          }}
          onKeep={() => keepPicked(over.lap)}
          next={null}
          onClose={close}
        />
      )}
    </>
  );
}

/** The hub suggests no photos of a lap: what is there was chosen. */
const photosOf = ({ id, name, startsAt, endsAt, photos, photoCount }: Lap, timeZone: string, unsaved: string[] | undefined) =>
  ({ key: id, title: `Photos of ${name}`, name, what: 'lap' as const, startsAt, endsAt, timeZone, chosen: unsaved ?? photos.map((photo) => photo.id), isChosen: true, count: photoCount });

/** What the owner said was no lap: folded, as it is seldom needed. */
function LeftOut({ laps, busy, onLap }: { laps: LeftOutLap[]; busy: boolean; onLap: (lapId: string) => void }) {
  if (laps.length === 0) return null;
  return (
    <details className="lap-list">
      <summary>Left out: {counted(laps.length, 'ride that was no lap', 'rides that were no laps')}</summary>
      <ul>
        {laps.map(({ id, name, from, to, distanceMeters }) => (
          <li key={id}>
            <span>
              <b>{name}</b>
              <small>
                {spanOf(from, to)}, {kilometers(distanceMeters)}
              </small>
            </span>
            <button type="button" className="btn small" aria-label={`${name} was a lap`} disabled={busy} onClick={() => onLap(id)}>
              It was a lap
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
