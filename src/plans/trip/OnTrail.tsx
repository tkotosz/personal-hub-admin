import { kilometers, stagesText } from '@tkotosz/adventure-kit/words';
import type { DoneOuting } from '../../trails/api.ts';
import { Link } from '../../ui/Link.tsx';
import type { TripPlanHead } from '../api.ts';

export const trailAddress = ({ id }: { id: string }): string => `/trails/${encodeURIComponent(id)}`;

type Props = {
  /** The trail it is an outing on. */
  trail: NonNullable<TripPlanHead['trail']>;
  stages: number[];
  /** What became part of the trail on its days. */
  outings: DoneOuting[];
  navigate: (to: string) => void;
};

/** Which trail an outing is on and for which stages; once something was done, that stands beside what was planned. */
export function OnTrail({ trail, stages, outings, navigate }: Props) {
  const link = (text: string) => (
    <Link className="plan-link" to={trailAddress(trail)} navigate={navigate}>
      {text}
    </Link>
  );
  if (outings.length === 0) {
    return (
      <p className="plan-hint">
        {stages.length === 0 ? 'An outing on' : `${stagesText(stages)} of`} {link(trail.name)}
      </p>
    );
  }
  const done = [...new Set(outings.flatMap((outing) => outing.stages))].sort((a, b) => a - b);
  return (
    <div className="plan-done">
      <b>
        {stagesText(done)}, {kilometers(outings.reduce((sum, { onTrailMeters }) => sum + onTrailMeters, 0))} of {trail.name}
      </b>
      <small>
        {stages.length > 0 && `Planned: ${stagesText(stages).toLowerCase()}. `}
        {link('Its photos and notes are on the page of the trail')}
      </small>
    </div>
  );
}
