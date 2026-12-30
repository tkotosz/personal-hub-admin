import { useCallback, useEffect, useMemo, useRef } from 'react';
import { decoded } from '../activities/polyline.ts';
import type { Coordinate, SpotPlace, SpotsOnMap } from '../activities/trackMap.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import type { Spot, SpotRoute } from './api.ts';

/** The decoded lines: a filter only hides some, so a long one is not decoded again. */
const known = new WeakMap<SpotRoute, Coordinate[][]>();
function linesOf(route: SpotRoute): Coordinate[][] {
  const lines = known.get(route) ?? route.lines.map(decoded);
  known.set(route, lines);
  return lines;
}
const onMap = ({ route, ...spot }: Spot): SpotPlace => ({ ...spot, route: route && { isExact: route.isExact, lines: linesOf(route) } });

/**
 * The spots as pins, with their routes. The map is loaded once; it moves to the spots when the `filters` are others, not when
 * one of them changed. The route of the `marked` one stands out.
 */
export function SpotsMap({ spots, marked, filters, onOpen }: { spots: Spot[]; marked: string | null; filters: string; onOpen: (id: string) => void }) {
  const map = useRef<SpotsOnMap | null>(null);
  const places = useMemo(() => spots.map(onMap), [spots]);
  // As they are when the map is there.
  const latest = useRef({ places, marked, filters, onOpen });
  latest.current = { places, marked, filters, onOpen };
  const drawn = useRef({ places, filters });

  const load = useCallback<LoadMap>(async () => {
    const { showSpots } = await import('../activities/trackMap.ts');
    return (container, onFailed) => {
      const now = latest.current;
      drawn.current = now;
      const shown = showSpots(container, now.places, now.marked, (id) => latest.current.onOpen(id), onFailed);
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, []);
  useEffect(() => {
    if (map.current === null || drawn.current.places === places) return;
    map.current.draw(places, marked, drawn.current.filters !== filters);
    drawn.current = { places, filters };
  }, [places, marked, filters]);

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
