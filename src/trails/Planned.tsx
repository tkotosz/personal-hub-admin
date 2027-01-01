import { spanOf, stagesText } from '@tkotosz/adventure-kit/words';
import { Link } from '../ui/Link.tsx';
import type { PlannedOuting } from './api.ts';

export const tripAddress = (tripId: string): string => `/trips/${encodeURIComponent(tripId)}`;

/** The outings on the trail that are planned and not over yet, the next one first; each leads to its plan. */
export function Planned({ outings, navigate }: { outings: PlannedOuting[]; navigate: (to: string) => void }) {
  if (outings.length === 0) return null;
  return (
    <section className="trail-planned" aria-label="Planned">
      <h2>Planned</h2>
      {outings.map(({ tripId, name, from, to, stages }) => (
        <Link key={tripId} className="" to={tripAddress(tripId)} navigate={navigate}>
          <b>{name}</b>
          <small>
            {spanOf(from, to)}
            {stages.length > 0 && ` · ${stagesText(stages)}`}
          </small>
        </Link>
      ))}
    </section>
  );
}
