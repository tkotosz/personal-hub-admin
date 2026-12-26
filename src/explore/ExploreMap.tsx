import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { Coordinate, Route, Shaded, ShadedMap, ShadedView } from '../activities/trackMap.ts';
import { MapBox, type LoadMap } from '../ui/MapBox.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { cornersOf } from './places.ts';

const HEIGHT = 360;
const NO_OUTLINE: Coordinate[][] = [];
const NO_ROUTES: Route[] = [];

type Props = {
  /** Undefined until their borders are loaded: an empty box of the same height. */
  areas: Shaded[] | undefined;
  /** Stronger lines over the areas. */
  outline?: Coordinate[][];
  routes?: Route[];
  label: string;
  /** Not closer than this: a small country is shown with what is around it. */
  maxZoom: number;
  onOpen: (id: string) => void;
  /** Towns are drawn finer, with their names on them. */
  areTowns?: boolean;
  /** What the colors mean. */
  legend?: ReactNode;
  /** A button on the map. */
  over?: ReactNode;
  /** On World: the borders of the countries come from Natural Earth too. */
  isWorld?: boolean;
  /** What went wrong with the borders. */
  error: string | null;
  onRetry: () => void;
};

/** The areas with their borders, those the owner was in filled; a tap on one opens it. The map is loaded once, and colored again as the filters change. */
export function ExploreMap({ areas, outline = NO_OUTLINE, routes = NO_ROUTES, label, maxZoom, onOpen, areTowns = false, legend, over, isWorld = false, error, onRetry }: Props) {
  // Apart: it takes a moment, and the lines come and go on the same areas.
  const corners = useMemo(() => (areas === undefined ? [] : cornersOf(areas)), [areas]);
  const view = useMemo(() => (areas === undefined ? null : { areas, corners, outline, routes }), [areas, corners, outline, routes]);
  const map = useRef<ShadedMap | null>(null);
  // As they are when the map is there.
  const latest = useRef({ view, onOpen });
  latest.current = { view, onOpen };
  const drawn = useRef<ShadedView | null>(null);

  const load = useCallback<LoadMap>(async () => {
    const { showShaded } = await import('../activities/trackMap.ts');
    return (container, onFailed) => {
      const now = latest.current.view ?? { areas: [], corners: [], outline: [], routes: [] };
      const shown = showShaded(container, now, { maxZoom, areTowns }, (id) => latest.current.onOpen(id), onFailed);
      drawn.current = now;
      map.current = shown;
      return () => {
        map.current = null;
        shown.remove();
      };
    };
  }, [maxZoom, areTowns]);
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
        <MapBox load={load} height={HEIGHT} label={label} over={over} fallback={<p className="muted">The map can't be shown now.</p>} />
      )}
      <div className="map-foot muted">
        {legend}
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
      <ErrorNote message={error && `The map: ${error}`} onRetry={onRetry} />
    </>
  );
}

/** What a stronger color stands for: `days` or `towns`. */
export function ShadesLegend({ of }: { of: 'days' | 'towns' }) {
  return (
    <span className="shades">
      fewer {of} <i aria-hidden="true" /> more {of}
    </span>
  );
}

/** The three ways a town is drawn; without `withOthers` only the two the owner came near. */
export function TownsLegend({ withOthers }: { withOthers: boolean }) {
  return (
    <span className="shades">
      <i className="swatch" aria-hidden="true" /> visited
      <i className="swatch passed" aria-hidden="true" /> only its border crossed
      {withOthers && (
        <>
          <i className="swatch other" aria-hidden="true" /> not visited
        </>
      )}
    </span>
  );
}

/** A button on a map that shows something and hides it again. `isBusy`: what it shows is on its way. */
export function MapSwitch({ isOn, isBusy = false, onChange, children }: { isOn: boolean; isBusy?: boolean; onChange: (isOn: boolean) => void; children: ReactNode }) {
  return (
    <span className="map-switch">
      <button type="button" aria-pressed={isOn} aria-busy={isBusy} onClick={() => onChange(!isOn)}>
        {children}
      </button>
    </span>
  );
}
