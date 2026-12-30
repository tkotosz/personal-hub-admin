import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import type { Trip } from './api.ts';
import { ICONS } from './icons.tsx';
import { daysOnMap } from './onMap.ts';
import type { TripOnMap } from './tripMap.ts';

/** What lies over the map: on the phone the page's bar and the buttons, on wide screens the heights at its bottom. */
const PADDING = {
  phone: { top: 92, left: 34, right: 34, bottom: 54 },
  wide: { top: 116, left: 70, right: 70, bottom: 150 },
};

/** The trip's map with its two buttons. It is loaded once and moves to the day that is read; null is the whole trip. */
export function TripMap({ trip, day, isWide, onDay, onWhole, onPhotos }: { trip: Trip; day: number | null; isWide: boolean; onDay: (day: number) => void; onWhole: () => void; onPhotos: (ids: string[]) => void }) {
  const [withPhotos, setWithPhotos] = useState(true);
  const map = useRef<TripOnMap | null>(null);
  const days = useMemo(() => daysOnMap(trip), [trip.days]);
  // As they are when the map is there.
  const latest = useRef({ days, day, withPhotos, onDay, onPhotos });
  latest.current = { days, day, withPhotos, onDay, onPhotos };
  const drawn = useRef({ days, day, withPhotos });

  const load = useCallback<LoadMap>(async () => {
    const { showTrip } = await import('./tripMap.ts');
    return (container, onFailed) => {
      const now = latest.current;
      drawn.current = now;
      const shown = showTrip(
        container,
        { days: now.days, day: now.day, withPhotos: now.withPhotos, padding: isWide ? PADDING.wide : PADDING.phone },
        { onDay: (n) => latest.current.onDay(n), onPhotos: (ids) => latest.current.onPhotos(ids) },
        onFailed,
      );
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, [isWide]);
  useEffect(() => {
    const shown = map.current;
    if (shown === null) return;
    const before = drawn.current;
    drawn.current = { days, day, withPhotos };
    if (before.days !== days) shown.draw(days);
    if (before.day !== day) shown.show(day);
    if (before.withPhotos !== withPhotos) shown.photosShown(withPhotos);
  }, [days, day, withPhotos]);

  const hasPhotos = days.some((d) => d.photos.length > 0);
  return (
    <div className="trip-map">
      <MapBox load={load} height="100%" label="Map of the trip" fallback={<p className="muted trip-no-map">The map can't be shown now.</p>} />
      <div className="trip-map-tools">
        {hasPhotos && (
          <button type="button" className="trip-chip" aria-pressed={withPhotos} onClick={() => setWithPhotos(!withPhotos)}>
            {ICONS.photo} Photos
          </button>
        )}
        <button type="button" className="trip-chip icon" aria-label="The whole trip" onClick={onWhole}>
          {ICONS.whole}
        </button>
      </div>
    </div>
  );
}
