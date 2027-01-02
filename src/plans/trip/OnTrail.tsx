import { kilometers, stagesText } from '@tkotosz/adventure-kit/words';
import type { DoneOuting } from '../../trails/api.ts';
import { Link } from '../../ui/Link.tsx';
import type { PlanTrail } from '../api.ts';

export const trailAddress = ({ id }: { id: string }): string => `/trails/${encodeURIComponent(id)}`;

/** `trail`: the one it is an outing on; `stages`: those it is for. */
type Props = { trail: PlanTrail; stages: number[]; navigate: (to: string) => void };

const TrailLink = ({ trail, text, navigate }: Omit<Props, 'stages'> & { text: string }) => (
  <Link className="plan-link" to={trailAddress(trail)} navigate={navigate}>
    {text}
  </Link>
);

/** Which trail an outing is on and for which stages, as a sentence. Without `navigate`, for guests, it leads nowhere. */
export const OnTrail = ({ trail, stages, navigate }: Omit<Props, 'navigate'> & { navigate: Props['navigate'] | null }) => (
  <>
    {stages.length === 0 ? 'An outing on' : `${stagesText(stages)} of`} {navigate === null ? trail.name : <TrailLink trail={trail} text={trail.name} navigate={navigate} />}.
  </>
);

/** What of an outing became part of its trail, beside what was planned. `outings`: at least one. */
export function DoneOnTrail({ trail, stages, outings, navigate }: Props & { outings: DoneOuting[] }) {
  const done = [...new Set(outings.flatMap((outing) => outing.stages))].sort((a, b) => a - b);
  return (
    <div className="plan-done">
      <b>
        {stagesText(done)}, {kilometers(outings.reduce((sum, { onTrailMeters }) => sum + onTrailMeters, 0))} of {trail.name}
      </b>
      <small>
        {stages.length > 0 && `Planned: ${stagesText(stages).toLowerCase()}. `}
        <TrailLink trail={trail} text="Its photos and notes are on the page of the trail" navigate={navigate} />
      </small>
    </div>
  );
}
