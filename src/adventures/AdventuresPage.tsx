import { Picture, PicturesFrom } from '@tkotosz/adventure-kit/ui';
import { count, counted, daysText, kilometers, percent, spanOf, today, TRAIL_COLORS } from '@tkotosz/adventure-kit/words';
import { useState } from 'react';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { createTrail } from '../trails/api.ts';
import { NewTrailForm, putLine, type TrailWords } from '../trails/TrailForm.tsx';
import { createTrip } from '../trips/api.ts';
import { tent } from '../trips/sign.tsx';
import { ownTimeZone, TripForm, type TripWords } from '../trips/TripForm.tsx';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, PageHead, Sheet } from '../ui/parts.tsx';
import { usePictures } from '../ui/pictures.ts';
import { useApi } from '../useApi.ts';
import { loadAdventures, type Adventure } from './api.ts';

/** Adventures (`/adventures`): the owner's trips and trails, the latest first, and new ones. */
export function AdventuresPage({ token, navigate, onSessionExpired }: PageProps) {
  const { value: adventures, error, reload } = useKept('adventures', () => loadAdventures(token), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const pictures = usePictures((fileId) => downloadFile(token, fileId));
  const [making, setMaking] = useState<'trip' | 'trail' | null>(null);
  const start = (what: 'trip' | 'trail') => {
    setError(null);
    setMaking(what);
  };
  const makeTrip = async ({ name, from, to, timeZone }: TripWords) => {
    const answer = await run(() => createTrip(token, { name, from, to, timeZone }));
    if (succeeded(answer) && answer?.trip) navigate(`/trips/${answer.trip.id}`);
  };
  const makeTrail = async ({ file, ...words }: TrailWords) => {
    const answer = await run(async () => createTrail(token, { ...words, fileId: await putLine(token, file) }));
    if (succeeded(answer) && answer?.trail) navigate(`/trails/${answer.trail.id}`);
  };

  return (
    <>
      <PageHead title="Adventures">
        <button className="btn" onClick={() => start('trail')}>
          New trail
        </button>
        <button className="btn primary" onClick={() => start('trip')}>
          New trip
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {adventures === undefined && error === null && <p className="muted">Loading…</p>}
      {adventures?.length === 0 && (
        <p className="page-note">No adventures yet. Give a trip its name and dates: its activities, photos, weather, new towns and new summits come by themselves. A trail is a long way done in many outings: it starts with a GPX file of its stages.</p>
      )}
      <PicturesFrom pictures={pictures}>
        <div className="trips">
          {adventures?.map((a) => (
            <Link key={a.id} className="trip-card" to={`${a.trail === null ? '/trips' : '/trails'}/${a.id}`} navigate={navigate}>
              <span className="trip-card-cover">{a.cover === null ? tent : <Picture photo={a.cover} isLarge alt="" />}</span>
              <b>{a.name}</b>
              {a.trail === null ? <TripLine trip={a} /> : <TrailLine trail={a.trail} isOnSite={a.isOnSite} />}
            </Link>
          ))}
        </div>
      </PicturesFrom>
      {making === 'trip' && (
        <Sheet title="New trip" onClose={() => setMaking(null)}>
          <TripForm first={{ name: '', from: today(), to: today(), timeZone: ownTimeZone(), text: '' }} hasText={false} busy={busy} action="Make the trip" onSave={(words) => void makeTrip(words)} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
      {making === 'trail' && (
        <Sheet title="New trail" onClose={() => setMaking(null)}>
          <NewTrailForm busy={busy} onSave={(words) => void makeTrail(words)} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
    </>
  );
}

function TripLine({ trip: { from, to, state, isShared, isOnSite } }: { trip: Adventure }) {
  if (from === null || to === null) return null;
  return (
    <span className="muted">
      {spanOf(from, to)} · {daysText(from, to)}
      {state === 'PLANNED' && ' · to come'}
      {isShared && ' · shared'}
      {isOnSite && ' · on my site'}
    </span>
  );
}

function TrailLine({ trail: { kind, distanceMeters, doneMeters, stageCount, doneStageCount }, isOnSite }: { trail: NonNullable<Adventure['trail']>; isOnSite: boolean }) {
  return (
    <>
      <span className="trail-bar" style={{ color: TRAIL_COLORS[kind] }} aria-hidden="true">
        <i style={{ width: percent(doneMeters, distanceMeters) }} />
      </span>
      <span className="muted">
        {percent(doneMeters, distanceMeters)} of {kilometers(distanceMeters)} · {count(doneStageCount)} of {counted(stageCount, 'stage', 'stages')}
        {isOnSite && ' · on my site'}
      </span>
    </>
  );
}
