import { useEffect, useRef, useState } from 'react';
import type { TripPlan } from '../../api.ts';
import { roadDays } from '../choices.ts';
import { pageInAddress, useNow, useRoadKept } from '../keeping.ts';
import { momentIn } from '../moment.ts';
import { RoadView, type RoadLinks } from '../RoadView.tsx';
import { DayPage } from './DayPage.tsx';
import { Overview } from './Overview.tsx';

const LINKS: RoadLinks = { plan: '#plan', day: (number) => `#day/${number}` };
const TODAY = '#today';

/** The file to take along: the trip, its days and the page for the road, each at an address of its own behind the #. */
export function FilePages({ plan, savedOn }: { plan: TripPlan; savedOn: string }) {
  const { kept, choose, pack, stay } = useRoadKept(plan.trip.id);
  const now = useNow();
  const days = roadDays(plan.days, kept.days);
  const moment = momentIn(days, plan.timeZone, kept.days, now);
  const today = moment === null ? undefined : days[moment.index];
  // during the trip it opens on today
  const [page, setPage] = useState(() => pageInAddress() || (moment === null ? 'plan' : 'today'));

  const keeping = useRef(stay);
  keeping.current = stay;
  useEffect(() => {
    const onPage = () => {
      setPage(pageInAddress() || 'plan');
      keeping.current();
      scrollTo(0, 0);
      document.querySelector('main')?.focus({ preventScroll: true });
    };
    addEventListener('hashchange', onPage);
    return () => removeEventListener('hashchange', onPage);
  }, []);

  if (page === 'today' && moment !== null) return <RoadView plan={plan} choices={kept.days} choose={choose} now={now} links={LINKS} />;
  const day = days.find(({ number }) => page === `day/${number}`);
  if (day !== undefined) return <DayPage key={day.number} plan={plan} days={days} day={day} choose={choose} links={LINKS} today={today === day ? TODAY : null} />;
  return <Overview plan={plan} days={days} savedOn={savedOn} links={LINKS} today={today === undefined ? null : TODAY} now={today?.number ?? null} packed={kept.packed} onPack={pack} />;
}
