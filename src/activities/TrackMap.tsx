import { useEffect, useRef, useState } from 'react';
import { TrackLine } from '../ui/parts.tsx';
import type { Coordinate } from './trackMap.ts';

type Point = { latitude: number | null; longitude: number | null };

/**
 * An opened activity's track on a map (`trackMap.ts`, loaded on first use). Without WebGL, when
 * MapLibre or the map's style can't load, or with too few points, the plain track line instead.
 */
export function TrackMap({ points, height }: { points: Point[]; height: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const track: Coordinate[] = points.flatMap((p) => (p.latitude === null || p.longitude === null ? [] : [[p.longitude, p.latitude] as Coordinate]));
  const drawable = track.length >= 2;

  useEffect(() => {
    const container = box.current;
    if (!drawable || failed || container === null) return;
    let remove: (() => void) | null = null;
    let gone = false;
    import('./trackMap.ts')
      .then(({ showTrack }) => {
        if (!gone) remove = showTrack(container, track, () => setFailed(true));
      })
      .catch(() => setFailed(true));
    return () => {
      gone = true;
      remove?.();
    };
    // Drawn once per set of points: `track` is derived from them.
  }, [points, drawable, failed]);

  if (!drawable || failed) return <TrackLine points={points} height={height} />;
  return <div ref={box} className="track-map" style={{ height }} role="region" aria-label="Map of the track" />;
}
