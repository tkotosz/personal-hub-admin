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

setMapWorker(workerUrl);

const address = location.pathname.replace(/\/$/, '');
const load = (name: string) => loadPicture(address, name);
/** It plays from there, and only as much as is watched is loaded. */
const clipOf = (name: string) => `${address}/photos/${name}/clip`;

/** A shared trip for everyone with its address: the owner's page without anything to change. */
function GuestPage() {
  /** Null when it is not shared. */
  const [trip, setTrip] = useState<GuestTrip | null | undefined>(undefined);
  const [hasFailed, setHasFailed] = useState(false);
  const pictures = usePictures(load, undefined, clipOf);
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
