import { useEffect } from 'react';
import { useKept } from '../../explore/useKept.ts';
import type { PageProps } from '../../shell/Shell.tsx';
import { ErrorNote } from '../../ui/parts.tsx';
import { usePageStyles } from '../../ui/pageStyles.ts';
import { loadTripPlan, type TripPlan } from '../api.ts';
import { roadDays } from './choices.ts';
import { useNow, useRoadKept } from './keeping.ts';
import { momentIn } from './moment.ts';
import { TakeAlong } from './file/TakeAlong.tsx';
import css from './road.css?inline';
import { RoadView } from './RoadView.tsx';
import { Sign } from './signs.tsx';
import { dayMonth } from './words.ts';

const WHITE = { light: '#ffffff', dark: '#ffffff' };

/** The page for the road (`/trips/<id>/today`), while the trip is on. */
export default function TodayPage({ token, id, navigate, onSessionExpired }: PageProps & { id: string }) {
  usePageStyles(css, WHITE);
  const { value: plan, error, reload } = useKept<TripPlan | null>(`plan ${id}`, () => loadTripPlan(token, id), onSessionExpired);
  const { kept, choose } = useRoadKept(id);
  const now = useNow();
  const trip = `/trips/${encodeURIComponent(id)}`;

  // what Claude changed meanwhile; without a network, or when it fails, the plan that is there stays
  useEffect(() => {
    const onSeen = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void reload();
    };
    document.addEventListener('visibilitychange', onSeen);
    return () => document.removeEventListener('visibilitychange', onSeen);
  }, [reload]);

  // the links of the page are plain ones: within the app they lead on without loading it again
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a');
      if (link === null || link.target !== '' || link.origin !== location.origin || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      navigate(link.pathname);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);

  if (plan != null && momentIn(roadDays(plan.days, kept.days), plan.timeZone, kept.days, now) !== null) {
    return <RoadView plan={plan} choices={kept.days} choose={choose} now={now} links={{ plan: trip, day: (number) => `${trip}/day/${number}` }} />;
  }
  return (
    <div className="road plain">
      <main>
        <nav className="top" aria-label="Trip">
          <a href={trip}>
            <Sign of="left" />
            All days
          </a>
        </nav>
        <ErrorNote message={error} onRetry={() => void reload()} />
        {plan === undefined && error === null && <p className="hint">Opening today…</p>}
        {plan === null && <p className="hint">There is no such trip.</p>}
        {plan != null && (
          <>
            <h1>{plan.trip.name}</h1>
            <p>
              This page is for the days of the trip, {dayMonth(plan.trip.from)} to {dayMonth(plan.trip.to)}. To have it without a network, save the plan on the phone before.
            </p>
            <div className="acts">
              <TakeAlong plan={plan} token={token} onSessionExpired={onSessionExpired} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
