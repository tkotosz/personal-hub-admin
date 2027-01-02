import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { decoded } from '../map/polyline.ts';
import { ICONS } from '../ui/icons.tsx';
import type { LoadMap } from '../ui/MapBox.tsx';
import { FULL_PADDING, MapFrame, type FullScreen } from '../ui/MapFrame.tsx';
import type { PhotoShown, Pictures } from '../ui/pictures.tsx';
import { daysOnMap } from './onMap.ts';
import type { TripOnMap } from './tripMap.ts';
import type { TripShown } from './types.ts';

/** What lies over the map: on the phone the page's bar and the buttons, on wide screens the heights at its bottom. */
const PADDING = {
  phone: { top: 92, left: 34, right: 34, bottom: 54 },
  wide: { top: 116, left: 70, right: 70, bottom: 150 },
};
/** The heights of a trip of one day are below its map; and the name of a summit is to the right of it. */
const PADDING_OF_ONE_DAY = {
  phone: { top: 104, left: 34, right: 96, bottom: 54 },
  wide: { top: 100, left: 60, right: 110, bottom: 50 },
};

type Props = { trip: TripShown; pictures: Pictures<PhotoShown>; planned: string[]; day: number | null; pointed: number | null; isWide: boolean; isOneDay: boolean; full: FullScreen; onMap: RefObject<TripOnMap | null>; /** It is there, perhaps not for the first time. */ onReady?: () => void; onDay: (day: number) => void; onWhole: () => void; onPoint: (day: number | null) => void; onPhotos: (ids: string[]) => void };

/** The trip's map with its buttons. It is loaded once and moves to the day that is read; null is the whole trip, as after a tap beside the routes. `onMap` is the map while it is there. */
export function TripMap({ trip, pictures, planned, day, pointed, isWide, isOneDay, full, onMap: map, onReady, onDay, onWhole, onPoint, onPhotos }: Props) {
  // so many lie over the way that it can't be seen: they come with their button
  const [withPhotos, setWithPhotos] = useState(false);
  const [withPlanned, setWithPlanned] = useState(true);
  /** Whether the map was moved by hand: then there is a way back to the whole, too. */
  const [isMoved, setIsMoved] = useState(false);
  const days = useMemo(() => daysOnMap(trip, pictures), [trip.days, pictures]);
  const plans = useMemo(() => (withPlanned ? planned.map(decoded) : []), [planned, withPlanned]);
  // As they are when the map is there.
  const latest = useRef({ isFull: full.isFull, days, day, plans, withPhotos, onReady, onDay, onWhole, onPoint, onPhotos });
  latest.current = { isFull: full.isFull, days, day, plans, withPhotos, onReady, onDay, onWhole, onPoint, onPhotos };
  const drawn = useRef({ days, day, plans, withPhotos });

  const load = useCallback<LoadMap>(async () => {
    const { showTrip } = await import('./tripMap.ts');
    return (container, onFailed) => {
      const now = latest.current;
      drawn.current = now;
      const shown = showTrip(
        container,
        { days: now.days, day: now.day, planned: now.plans, withPhotos: now.withPhotos, isOneDay, padding: () => (latest.current.isFull ? FULL_PADDING : (isOneDay ? PADDING_OF_ONE_DAY : PADDING)[isWide ? 'wide' : 'phone']) },
        {
          onDay: (n) => (n === null ? latest.current.onWhole() : latest.current.onDay(n)),
          onPoint: (n) => latest.current.onPoint(n),
          onPhotos: (ids) => latest.current.onPhotos(ids),
          onMoved: setIsMoved,
        },
        onFailed,
      );
      map.current = shown;
      now.onReady?.();
      return () => {
        map.current = null;
        setIsMoved(false);
        shown.remove();
      };
    };
  }, [isWide, isOneDay, map]);
  useEffect(() => {
    const shown = map.current;
    if (shown === null) return;
    const before = drawn.current;
    drawn.current = { days, day, plans, withPhotos };
    if (before.days !== days) shown.draw(days);
    if (before.plans !== plans) shown.planned(plans);
    if (before.day !== day) shown.show(day);
    if (before.withPhotos !== withPhotos) shown.photosShown(withPhotos);
  }, [days, day, plans, withPhotos, map]);
  useEffect(() => {
    map.current?.point(pointed);
  }, [pointed, map]);

  const hasPhotos = days.some((d) => d.photos.length > 0);
  return (
    <div className="trip-map">
      <MapFrame full={full} load={load} label="Map of the trip" fallback={<p className="muted trip-no-map">The map can't be shown now.</p>}>
        {((!isOneDay && day !== null) || isMoved) && (
          <button type="button" className="trip-chip" onClick={() => (isOneDay || day === null ? map.current?.show(day) : onWhole())}>
            {isOneDay ? 'Whole way' : 'Whole trip'}
          </button>
        )}
        {planned.length > 0 && (
          <button type="button" className="trip-chip" aria-pressed={withPlanned} onClick={() => setWithPlanned(!withPlanned)}>
            Planned
          </button>
        )}
        {hasPhotos && (
          <button type="button" className="trip-chip" aria-pressed={withPhotos} onClick={() => setWithPhotos(!withPhotos)}>
            {ICONS.photo} Photos
          </button>
        )}
      </MapFrame>
    </div>
  );
}
