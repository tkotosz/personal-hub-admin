import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { ShadedMap } from '../activities/trackMap.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import type { Explored } from './api.ts';
import { shaded, viewOf } from './places.ts';
import type { Borders } from './useKept.ts';

const HEIGHT = 360;

type Props = {
  places: (Pick<Explored, 'name' | 'visited' | 'dayCount'> & { id: string })[];
  /** Undefined until they are loaded: an empty box of the same height. */
  borders: Borders | undefined;
  label: string;
  /** Not closer than this: a small country is shown with what is around it. */
  maxZoom: number;
  onOpen: (id: string) => void;
  /** On World: the borders of the countries come from Natural Earth too. */
  isWorld?: boolean;
};

/** The places with their borders, those the owner was in filled, stronger with more days; a tap on one opens it. The map is loaded once, and colored again as the filters change. */
export function ExploreMap({ places, borders, label, maxZoom, onOpen, isWorld = false }: Props) {
  const view = useMemo(() => (borders === undefined ? null : viewOf(shaded(places, borders))), [places, borders]);
  const map = useRef<ShadedMap | null>(null);
  // As they are when the map is there.
  const latest = useRef({ view, onOpen });
  latest.current = { view, onOpen };
  const drawn = useRef(view);

  const load = useCallback<LoadMap>(async () => {
    const { showShaded } = await import('../activities/trackMap.ts');
    return (container, onFailed) => {
      const now = latest.current.view ?? { areas: [], corners: [] };
      const shown = showShaded(container, now, maxZoom, (id) => latest.current.onOpen(id), onFailed);
      drawn.current = now;
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, [maxZoom]);
  useEffect(() => {
    if (map.current === null || view === null || drawn.current === view) return;
    // It moves only when it has something else to show: the owner may have moved it.
    map.current.draw(view, String(view.corners) !== String(drawn.current?.corners));
    drawn.current = view;
  }, [view]);

  return (
    <>
      {view === null ? (
        <div className="track-map" style={{ height: HEIGHT }} aria-hidden="true" />
      ) : (
        <MapBox load={load} height={HEIGHT} label={label} fallback={<p className="muted">The map can't be shown now.</p>} />
      )}
      <div className="map-foot muted">
        {places.length > 1 && (
          <span className="shades">
            fewer days <i aria-hidden="true" /> more days
          </span>
        )}
        <span className="credit">
          Borders: ©{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap contributors
          </a>
          {isWorld && (
            <>
              ,{' '}
              <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
                Natural Earth
              </a>
            </>
          )}
        </span>
      </div>
    </>
  );
}
