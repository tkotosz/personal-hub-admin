import { useKept } from '../../explore/useKept.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { BackToAdventures } from '../../adventures/Back.tsx';
import TripPage from '../../trips/TripPage.tsx';
import { ErrorNote } from '../../ui/parts.tsx';
import { loadTripPlan, type TripPlan } from '../api.ts';
import { PlanPage } from './PlanPage.tsx';

/**
 * The address of a trip: its plan before and while it is on, and what was done once it is over. `?view=plan` and `?view=done`
 * show the other one. `number`: the day of the plan that is open.
 */
export default function TripPages({ id, number, ...page }: PageProps & { id: string; number: number | null }) {
  const { token, search, navigate, onSessionExpired } = page;
  const { value: plan, error, reload, keep } = useKept<TripPlan | null>(`plan ${id}`, () => loadTripPlan(token, id), onSessionExpired);
  if (plan == null) {
    return (
      <main className="trip-none">
        <nav className="trip-bar" aria-label="Trip">
          <BackToAdventures navigate={navigate} />
        </nav>
        <ErrorNote message={error} onRetry={() => void reload()} />
        {error === null && <p className="muted">{plan === null ? 'There is no such trip.' : 'Loading the trip…'}</p>}
      </main>
    );
  }
  const { state } = plan.trip;
  const view = search.get('view') ?? (state === 'FINISHED' || (state === 'ONGOING' && plan.trip.plan === null) ? 'done' : 'plan');
  if (number === null && view === 'done') return <TripPage {...page} id={id} plan={plan.trip.plan === null ? null : plan} />;
  return <PlanPage {...page} plan={plan} number={number} keep={(change) => keep((now) => now && change(now))} reload={reload} />;
}
