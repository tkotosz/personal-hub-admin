import { useMemo } from 'react';
import { distanceScale, type Filters } from './filters.ts';
import type { Overview } from './overview.ts';

type Bounds = Pick<Filters, 'minKm' | 'maxKm'>;

/** The distance: a slider with two ends, and a field for each. An end at the edge of the slider is open. */
export function DistanceFilter({ activities, filters, now, onChange }: { activities: Overview[]; filters: Filters; now: Date; onChange: (bounds: Partial<Bounds>) => void }) {
  const { minKm, maxKm } = filters;
  const scale = useMemo(() => distanceScale(activities, filters, now), [activities, filters, now]);
  const within = (km: number) => (scale === null ? km : Math.min(scale.max, Math.max(scale.min, km)));
  const low = within(minKm ?? -Infinity);
  const high = within(maxKm ?? Infinity);
  const share = (km: number) => (scale === null ? 0 : ((km - scale.min) / (scale.max - scale.min)) * 100);

  return (
    <div className="field" role="group" aria-label="Distance">
      <span className="muted">Distance</span>
      {scale !== null && (
        <>
          <div className="range" style={{ background: `linear-gradient(to right, var(--line) ${share(low)}%, var(--accent) ${share(low)}% ${share(high)}%, var(--line) ${share(high)}%) center / calc(100% - 24px) 4px no-repeat` }}>
            <input
              type="range"
              aria-label="Shortest distance"
              // on top where both ends meet at the right, or neither could be moved
              style={{ zIndex: share(low) > 50 ? 1 : 0 }}
              aria-valuetext={minKm === null ? 'any' : `${minKm} km`}
              min={scale.min}
              max={scale.max}
              value={low}
              onChange={(e) => {
                const km = Math.min(Number(e.target.value), high);
                onChange({ minKm: km <= scale.min ? null : km });
              }}
            />
            <input
              type="range"
              aria-label="Longest distance"
              aria-valuetext={maxKm === null ? 'any' : `${maxKm} km`}
              min={scale.min}
              max={scale.max}
              value={high}
              onChange={(e) => {
                const km = Math.max(Number(e.target.value), low);
                onChange({ maxKm: km >= scale.max ? null : km });
              }}
            />
          </div>
          <div className="range-ends muted" aria-hidden="true">
            <span>{scale.min} km</span>
            <span>{scale.max} km</span>
          </div>
        </>
      )}
      <div className="two">
        <label>
          At least (km)
          <input type="number" inputMode="decimal" min={0} step="any" placeholder="any" value={minKm ?? ''} onChange={(e) => onChange({ minKm: kilometers(e.target.value) })} />
        </label>
        <label>
          At most (km)
          <input type="number" inputMode="decimal" min={0} step="any" placeholder="any" value={maxKm ?? ''} onChange={(e) => onChange({ maxKm: kilometers(e.target.value) })} />
        </label>
      </div>
    </div>
  );
}

const kilometers = (text: string): number | null => (text === '' || Number(text) < 0 ? null : Number(text));
