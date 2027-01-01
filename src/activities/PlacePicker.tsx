import { MapBox, type LoadMap } from '@tkotosz/adventure-kit/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { frequentPlaces, radiusText, type Near } from './filters.ts';
import type { Overview, Point } from './overview.ts';
import type { PlaceMap } from './trackMap.ts';

const NEAR_METERS = 1000;
/** How near can count: closer together at the near end, where it matters more. */
const RADII = [100, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10_000, 15_000, 20_000];

/** A place for "starts near" or "ends near": a tap on the map, on one of the places most activities start (or end) at, or where the device is. */
export function PlacePicker({ end, activities, near, onChange }: { end: 'start' | 'end'; activities: Overview[]; near: Near | null; onChange: (near: Near) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const suggestions = useMemo(
    () => frequentPlaces(activities, end).map((p) => ({ ...p, label: `${p.count} ${p.count === 1 ? 'activity' : 'activities'} ${end === 'start' ? 'started' : 'ended'} here` })),
    [activities, end],
  );
  const map = useRef<PlaceMap | null>(null);
  // What the map needs when it is drawn or tapped: as it is then, without drawing the map again for it.
  const latest = useRef({ near, onChange });
  latest.current = { near, onChange };
  const choose = useCallback(({ latitude, longitude }: Point) => {
    setProblem(null);
    latest.current.onChange({ latitude, longitude, meters: latest.current.near?.meters ?? NEAR_METERS });
  }, []);

  const load = useCallback<LoadMap>(
    async () => {
      const { showPlaces } = await import('./trackMap.ts');
      return (container, onFailed) => {
        const shown = showPlaces(container, suggestions, latest.current.near, (latitude, longitude) => choose({ latitude, longitude }), onFailed);
        map.current = shown;
        return () => {
          map.current = null;
          shown.remove();
        };
      };
    },
    [suggestions, choose],
  );
  useEffect(() => {
    map.current?.show(near);
  }, [near]);

  const locate = () => {
    setIsLocating(true);
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false);
        choose(coords);
      },
      () => {
        setIsLocating(false);
        setProblem('Your location could not be found.');
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const radius = near?.meters ?? NEAR_METERS;
  return (
    <div className="card place-picker" role="group" aria-label={end === 'start' ? 'Start place' : 'End place'}>
      <MapBox load={load} height={240} label={end === 'start' ? 'Map of the starts' : 'Map of the ends'} fallback={<p className="muted">The map can't be shown now.</p>} />
      {near === null && <p className="muted">Tap the map, or a number: the places most activities {end} at.</p>}
      {problem !== null && <p className="bad" role="alert">{problem}</p>}
      <button type="button" className="btn" disabled={isLocating} onClick={locate}>
        {isLocating ? 'Finding you…' : 'Where I am now'}
      </button>
      {near !== null && (
        <label>
          Near is within {radiusText(radius)}
          <input
            type="range"
            aria-valuetext={radiusText(radius)}
            min={0}
            max={RADII.length - 1}
            value={Math.max(0, RADII.findIndex((meters) => meters >= radius))}
            onChange={(e) => onChange({ ...near, meters: RADII[Number(e.target.value)] })}
          />
        </label>
      )}
    </div>
  );
}
