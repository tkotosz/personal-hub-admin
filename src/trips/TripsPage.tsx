import { useCallback, useState } from 'react';
import { useKept } from '../explore/useKept.ts';
import { downloadFile } from '../files/api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { today } from '../ui/days.ts';
import { Link } from '../ui/Link.tsx';
import { ErrorNote, PageHead, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { createTrip, loadTrips } from './api.ts';
import { Picture, Pictures } from './pictures.tsx';
import { tent } from './sign.tsx';
import { ownTimeZone, TripForm } from './TripForm.tsx';
import { daysText, spanOf } from './words.ts';

/** Trips (`/trips`): the owner's trips, the latest first, and a new one from a name and two dates. */
export function TripsPage({ token, navigate, onSessionExpired }: PageProps) {
  const { value: trips, error, reload } = useKept('trips', () => loadTrips(token), onSessionExpired);
  const { busy, error: problem, setError, run, succeeded } = useApi(onSessionExpired);
  const load = useCallback((fileId: string) => downloadFile(token, fileId), [token]);
  const [isMaking, setIsMaking] = useState(false);
  const make = async (words: { name: string; from: string; to: string; timeZone: string }) => {
    const { name, from, to, timeZone } = words;
    const answer = await run(() => createTrip(token, { name, from, to, timeZone }));
    if (succeeded(answer) && answer?.trip) navigate(`/trips/${answer.trip.id}`);
  };
  const start = () => {
    setError(null);
    setIsMaking(true);
  };

  return (
    <>
      <PageHead title="Trips">
        <button className="btn primary" onClick={start}>
          New trip
        </button>
      </PageHead>
      <ErrorNote message={error} onRetry={() => void reload()} />
      {trips === undefined && error === null && <p className="muted">Loading…</p>}
      {trips?.length === 0 && <p className="page-note">No trips yet. Give one a name and its dates: its activities, photos, weather, new towns and new summits come by themselves.</p>}
      <Pictures load={load}>
        <div className="trips">
          {trips?.map((t) => (
            <Link key={t.id} className="trip-card" to={`/trips/${t.id}`} navigate={navigate}>
              <span className="trip-card-cover">{t.cover === null ? tent : <Picture photo={t.cover} isLarge alt="" />}</span>
              <b>{t.name}</b>
              <span className="muted">
                {spanOf(t.from, t.to)} · {daysText(t.from, t.to)}
                {t.isShared && ' · shared'}
              </span>
            </Link>
          ))}
        </div>
      </Pictures>
      {isMaking && (
        <Sheet title="New trip" onClose={() => setIsMaking(false)}>
          <TripForm first={{ name: '', from: today(), to: today(), timeZone: ownTimeZone(), text: '' }} hasText={false} busy={busy} action="Make the trip" onSave={(words) => void make(words)} />
          <ErrorNote message={problem} />
        </Sheet>
      )}
    </>
  );
}
