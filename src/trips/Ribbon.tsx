import type { TripDay } from './api.ts';
import { profileOf, rangeOf, titleOf } from './words.ts';

/** Kilometers a day counts for at least, so that a short or a quiet one can still be tapped. */
const LEAST = 14;

/** The heights of the whole trip, a part for each day as wide as it was long: also the way to a day. */
export function Ribbon({ days, day, onDay }: { days: TripDay[]; day: number | null; onDay: (day: number) => void }) {
  const range = rangeOf(days);
  return (
    <div className="trip-ribbon" role="group" aria-label="Days">
      {days.map((d) => {
        const profile = profileOf(d, range);
        return (
          <button key={d.number} type="button" style={{ flexGrow: Math.max(d.distanceMeters / 1000, LEAST) }} aria-label={`Day ${d.number}, ${titleOf(d)}`} aria-pressed={d.number === day} onClick={() => onDay(d.number)}>
            {profile !== null && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d={profile} />
              </svg>
            )}
            <span>{d.number}</span>
          </button>
        );
      })}
    </div>
  );
}
