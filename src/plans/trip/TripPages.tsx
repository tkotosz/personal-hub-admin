import { useKept } from '../../explore/useKept.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { BackToAdventures } from '../../adventures/Back.tsx';
import { loadTrailOutings, type DoneOuting } from '../../trails/api.ts';
import TripPage from '../../trips/TripPage.tsx';
import { ErrorNote } from '../../ui/parts.tsx';
import { loadTripPlan, type TripPlan } from '../api.ts';
import { PlanPage } from './PlanPage.tsx';

/**
 * The address of a trip: its plan before and while it is on, and what was done once it is over. `?view=plan` and `?view=done`
 * show the other one. When what was done is part of a trail, its photos and notes are on the trail's page, and here the plan stays.
 * `number`: the day of the plan that is open.
 */
export default function TripPages({ id, number, ...page }: PageProps & { id: string; number: number | null }) {
  const { token, search, navigate, onSessionExpired } = page;
  const { value: plan, error, reload, keep } = useKept<TripPlan | null>(`plan ${id}`, () => loadTripPlan(token, id), onSessionExpired);
  // nothing is done before it began
  const trailId = (plan != null && plan.trip.state !== 'PLANNED' && plan.head.trail?.id) || null;
  const onTrail = useKept<DoneOuting[]>(`outings ${trailId}`, () => loadTrailOutings(token, [trailId!]), onSessionExpired, trailId !== null);
  const outings = trailId === null ? [] : onTrail.value?.filter(({ tripId }) => tripId === id);
  const view = plan == null ? null : (search.get('view') ?? (plan.trip.state === 'FINISHED' || (plan.trip.state === 'ONGOING' && plan.trip.plan === null) ? 'done' : 'plan'));
  const isStory = number === null && view === 'done';
  if (plan == null || (isStory && outings === undefined)) {
    return (
      <main className="trip-none">
        <nav className="trip-bar" aria-label="Trip">
          <BackToAdventures navigate={navigate} />
        </nav>
        <ErrorNote message={error ?? onTrail.error} onRetry={() => void (plan == null ? reload() : onTrail.reload())} />
        {error === null && onTrail.error === null && <p className="muted">{plan === null ? 'There is no such trip.' : 'Loading the trip…'}</p>}
      </main>
    );
  }
  if (isStory && outings?.length === 0) return <TripPage {...page} id={id} plan={plan.trip.plan === null ? null : plan} />;
  return <PlanPage {...page} plan={plan} number={number} outings={outings ?? []} keep={(change) => keep((now) => now && change(now))} reload={reload} />;
}
