import { useCallback, useEffect, useRef, useState } from 'react';
import type { HubMap } from '../map/hubMap.ts';
import { decoded } from '../map/polyline.ts';
import type { AdventureOnMap, Coordinate, Covered, Focus, OnMap } from '../map/types.ts';
import type { LoadMap } from '../ui/MapBox.tsx';
import { MapFrame, type FullScreen } from '../ui/MapFrame.tsx';
import type { LakeWater } from './types.ts';

/** What lies over the map: on the phone the page's bar and the buttons, on wide screens and over the whole window the buttons. */
const COVERED: Record<'phone' | 'wide' | 'full', Covered> = {
  phone: { top: 18, left: 0, right: 0, bottom: 0 },
  wide: { top: 20, left: 30, right: 30, bottom: 10 },
  full: { top: 54, left: 0, right: 0, bottom: 54 },
};
/** A small lake is shown with what is around it. */
const CLOSEST = 13;

/** The way around a lake as the map draws it: a bright line, dashed while it is still to ride. */
export const wayOnMap = ({ way, sums }: LakeWater & { sums: { count: number } }): Pick<AdventureOnMap, 'done' | 'ahead'> => {
  const lines = way.map(decoded);
  return sums.count > 0 ? { done: lines, ahead: [] } : { done: [], ahead: lines };
};

/** All of the lake, for the map to go to. */
export const pointsOf = ({ outline, way }: LakeWater): Coordinate[] => [...outline, ...way].flatMap(decoded);

type Props = {
  /** Keep it (useMemo): what is another object is drawn again. */
  content: OnMap;
  /** With another key the map goes there. */
  focus: Omit<Focus, 'maxZoom'>;
  isWide: boolean;
  full: FullScreen;
  label: string;
  /** What a bar hides of the map's top on a phone, in pixels: no name is drawn there. */
  barHeight?: number;
  /** The button that leads back to all of it: there while `isPart` is shown, and once the map was moved by hand. */
  whole: { says: string; isPart: boolean; onWhole: () => void };
};

/** The one map (`showHubMap`) in a page of lakes. It is loaded once, and stays fitted to its focus until someone moves it. */
export function LakesMap({ content, focus, isWide, full, label, barHeight = COVERED.phone.top, whole }: Props) {
  const map = useRef<{ hub: HubMap; fit: () => void } | null>(null);
  const [isMoved, setIsMoved] = useState(false);
  // as they are when the map is there
  const latest = useRef({ content, focus, covered: COVERED.wide });
  latest.current = { content, focus, covered: full.isFull ? COVERED.full : isWide ? COVERED.wide : { ...COVERED.phone, top: barHeight } };

  const load = useCallback<LoadMap>(async () => {
    const { showHubMap } = await import('../map/engine.ts');
    return (container, onFailed) => {
      const sizeNow = () => `${container.clientWidth} ${container.clientHeight}`;
      let size = sizeNow();
      let isFitting = false;
      let isByHand = false;
      const setByHand = (is: boolean) => {
        isByHand = is;
        setIsMoved(is);
      };
      const onMoved = () => {
        // another size of its box is a move, too, as on a phone that is turned
        if (sizeNow() !== size) {
          size = sizeNow();
          if (!isByHand) fit();
        } else if (isFitting) isFitting = false;
        else setByHand(true);
      };
      const now = latest.current;
      const hub = showHubMap(container, { content: now.content, focus: { ...now.focus, maxZoom: CLOSEST }, view: null, covered: now.covered, onMoved }, () => undefined, onFailed);
      if (hub === null) return () => undefined;
      const fit = () => {
        setByHand(false);
        // with other edges the map moves at once: only then it goes
        isFitting = true;
        hub.cover(latest.current.covered);
        isFitting = latest.current.focus.points.length > 0;
        hub.go({ ...latest.current.focus, maxZoom: CLOSEST });
      };
      map.current = { hub, fit };
      return () => {
        map.current = null;
        setIsMoved(false);
        hub.remove();
      };
    };
  }, []);
  useEffect(() => {
    map.current?.hub.draw(content);
  }, [content]);
  const fitted = useRef(focus.key);
  useEffect(() => {
    if (focus.key === fitted.current) return;
    fitted.current = focus.key;
    map.current?.fit();
  }, [focus.key]);

  return (
    <div className="trip-map">
      <MapFrame full={full} load={load} label={label} fallback={<p className="muted trip-no-map">The map can't be shown now.</p>}>
        {(whole.isPart || isMoved) && (
          <button type="button" className="trip-chip" onClick={whole.onWhole}>
            {whole.says}
          </button>
        )}
      </MapFrame>
    </div>
  );
}
