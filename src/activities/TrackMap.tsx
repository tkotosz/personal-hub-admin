import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { MapBox, type LoadMap } from '@tkotosz/adventure-kit/ui';
import { useCallback } from 'react';
import { TrackLine } from '../ui/parts.tsx';
import type { Place } from './trackMap.ts';

type Point = { latitude: number | null; longitude: number | null };

const NO_SUMMITS: Place[] = [];

/**
 * An opened activity's track on a map (`trackMap.ts`), with the summits it reached. Without a map, or
 * with too few points, the plain track line instead.
 */
export function TrackMap({ points, summits = NO_SUMMITS, height }: { points: Point[]; summits?: Place[]; height: number }) {
  const load = useCallback<LoadMap>(
    async () => {
      const { showTrack } = await import('./trackMap.ts');
      return (container, onFailed) => showTrack(container, located(points), summits, onFailed);
    },
    [points, summits],
  );
  const line = <TrackLine points={points} height={height} />;
  if (located(points).length < 2) return line;
  return <MapBox load={load} height={height} label="Map of the track" fallback={line} />;
}

const located = (points: Point[]): Coordinate[] =>
  points.flatMap((p) => (p.latitude === null || p.longitude === null ? [] : [[p.longitude, p.latitude] as Coordinate]));
