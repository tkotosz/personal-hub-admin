import { setMapWorker } from '@tkotosz/adventure-kit/map';
import { TripView } from '@tkotosz/adventure-kit/trip';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import '@tkotosz/adventure-kit/styles.css';
import '../trips/trip.css';
import { usePictures } from '../ui/pictures.ts';
import { loadPicture, loadShared, type GuestTrip } from './copy.ts';
import { GuestPlanPage } from './GuestPlanPage.tsx';

setMapWorker(workerUrl);

/** `/trip/<address>`, and of a planned day `/trip/<address>/day/<number>`. */
const partsOf = (path: string) => /^(\/trip\/[^/]+)(?:\/day\/(\d+))?/.exec(path);
const address = partsOf(location.pathname)?.[1] ?? '';
const dayOf = (path: string): number | null => (partsOf(path)?.[2] === undefined ? null : Number(partsOf(path)![2]));
const load = (name: string) => loadPicture(address, name);
/** It plays from there, and only as much as is watched is loaded. */
const clipOf = (name: string) => `${address}/photos/${name}/clip`;

/** A shared trip for everyone with its address, its plan or what was done: the owner's page without anything to change. */
function GuestPage() {
  /** Null when it is not shared. */
  const [trip, setTrip] = useState<GuestTrip | null | undefined>(undefined);
  const [hasFailed, setHasFailed] = useState(false);
  const pictures = usePictures(load, { clipOf });
  const open = useCallback(() => {
    setHasFailed(false);
    loadShared(address).then(
      (found) => {
        if (found !== null) document.title = found.name;
        setTrip(found);
      },
      () => setHasFailed(true),
    );
  }, []);
  useEffect(() => open(), [open]);

  const [number, setNumber] = useState(() => dayOf(location.pathname));
  const navigate = useCallback((to: string) => {
    // from what lies over a page (useOver): its step would lead back to the page without it
    history[history.state?.isOver ? 'replaceState' : 'pushState']({ from: location.pathname }, '', to);
    setNumber(dayOf(to));
    scrollTo(0, 0);
  }, []);
  useEffect(() => {
    const onBack = () => setNumber(dayOf(location.pathname));
    addEventListener('popstate', onBack);
    return () => removeEventListener('popstate', onBack);
  }, []);

  const isPlan = trip != null && trip.plan !== null;
  // a page that stayed open shows the plan as it is now, when somebody comes back to it
  useEffect(() => {
    if (!isPlan) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadShared(address).then(setTrip, () => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isPlan]);

  if (isPlan) return <GuestPlanPage trip={trip} address={address} number={number} navigate={navigate} />;
  if (trip) return <TripView trip={trip} pictures={pictures} bar={null} tools={null} />;
  return (
    <main className="trip-none trip-closed">
      {hasFailed ? (
        <>
          <p role="alert">The trip could not be loaded.</p>
          <button type="button" className="btn" onClick={open}>
            Try again
          </button>
        </>
      ) : trip === null ? (
        <>
          <h1>There is no trip here</h1>
          <p className="muted">The link is not complete, or the trip is no longer shared.</p>
        </>
      ) : (
        <p className="muted">Opening the trip…</p>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GuestPage />
  </StrictMode>,
);
