import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Loads what draws a map in the container: it gives what removes the map, and calls `onFailed` when it can't be shown. */
export type LoadMap = () => Promise<(container: HTMLElement, onFailed: () => void) => () => void>;

/**
 * A box with a map in it. `load` brings MapLibre on first use, so the rest of the app does not carry
 * it, and is run again when it changes (keep it with useCallback). Without WebGL, or when MapLibre or
 * the map's style can't load, the fallback is shown instead. `over` lies on the map, in its top right corner.
 */
export function MapBox({ load, height, label, fallback, over }: { load: LoadMap; height: number | string; label: string; fallback: ReactNode; over?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = box.current;
    if (failed || container === null) return;
    let remove: (() => void) | null = null;
    let gone = false;
    load()
      .then((draw) => {
        // Never a map only to remove it: removing it would take the box's styles from the next one.
        if (!gone) remove = draw(container, () => setFailed(true));
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      remove?.();
    };
  }, [load, failed]);

  if (failed) return fallback;
  const map = <div ref={box} className="track-map" style={{ height }} role="region" aria-label={label} />;
  if (over === undefined) return map;
  return (
    <div className="map-under">
      {map}
      <div className="map-over">{over}</div>
    </div>
  );
}
