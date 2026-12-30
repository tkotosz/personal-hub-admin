import { useCallback, useEffect, useRef } from 'react';
import type { SpotsOnMap } from '../activities/trackMap.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import type { Spot } from './api.ts';

/** The spots as pins. The map is loaded once; it moves to the spots when the `filters` are others, not when one of them changed. */
export function SpotsMap({ spots, filters, onOpen }: { spots: Spot[]; filters: string; onOpen: (id: string) => void }) {
  const map = useRef<SpotsOnMap | null>(null);
  // As they are when the map is there.
  const latest = useRef({ spots, filters, onOpen });
  latest.current = { spots, filters, onOpen };
  const drawn = useRef({ spots, filters });

  const load = useCallback<LoadMap>(async () => {
    const { showSpots } = await import('../activities/trackMap.ts');
    return (container, onFailed) => {
      drawn.current = latest.current;
      const shown = showSpots(container, latest.current.spots, (id) => latest.current.onOpen(id), onFailed);
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, []);
  useEffect(() => {
    if (map.current === null || drawn.current.spots === spots) return;
    map.current.draw(spots, drawn.current.filters !== filters);
    drawn.current = { spots, filters };
  }, [spots, filters]);

  return (
    <div className="spots-map">
      <MapBox load={load} height="var(--spots-map)" label="Map of the places" fallback={<p className="muted">The map can't be shown now.</p>} />
      <div className="map-foot muted">
        <span className="credit">
          Map: ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
        </span>
      </div>
    </div>
  );
}
