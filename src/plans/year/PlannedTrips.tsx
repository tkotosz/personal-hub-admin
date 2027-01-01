import { count, counted, kilometers, stagesText } from '@tkotosz/adventure-kit/words';
import type { CSSProperties } from 'react';
import { Link } from '../../ui/Link.tsx';
import type { PlanPeriod, YearTrip } from '../api.ts';
import { tripColor, daysOffOf, drawingOf, dueText, nextOf, otherDatesOf, spanText, tasksOf, timeTo, whenOf } from './year.ts';

const inColor = (trip: YearTrip) => ({ '--trip': tripColor(trip) }) as CSSProperties;
const pathOf = (trip: YearTrip) => `/trips/${encodeURIComponent(trip.id)}`;
const rounded = (meters: number) => count(Math.round(meters / 10) * 10);

/** The trip that is on, or the next one: first on a phone, and on a wide screen only while it is on. */
export function NextTrip({ trips, today, navigate }: { trips: YearTrip[]; today: string; navigate: (to: string) => void }) {
  const next = nextOf(trips, today);
  if (next === null) return null;
  const { trip, words, isOn } = next;
  const about = [spanText(trip.from, trip.to), trip.distanceMeters > 0 && kilometers(trip.distanceMeters), trip.plan?.sleep?.toLowerCase()].filter(Boolean).join(' · ');
  return (
    <div style={inColor(trip)}>
      <Link className={isOn ? 'year-next is-on' : 'year-next'} to={pathOf(trip)} navigate={navigate}>
        <span>{words}</span>
        <strong>{trip.name}</strong>
        <small>{about}</small>
      </Link>
    </div>
  );
}

type Props = {
  trips: YearTrip[];
  today: string;
  lit: string | null;
  onLight: (id: string | null) => void;
  busy: boolean;
  /** Makes one of its other dates the dates of the trip. */
  onMove: (trip: YearTrip, to: PlanPeriod) => void;
  navigate: (to: string) => void;
};

/** The trips that are to come, by date: when, the way, what it is, what is next to do for it, and how long. */
export function PlannedTrips({ trips, today, lit, onLight, busy, onMove, navigate }: Props) {
  if (trips.length === 0) return null;
  return (
    <section className="year-planned" aria-label="Planned">
      <div className="year-head">
        <h2>Planned</h2>
        <small>the first one {timeTo(trips[0].from, today)}</small>
      </div>
      {trips.map((trip) => (
        <div key={trip.id} className={trip.id === lit ? 'year-trip lit' : 'year-trip'} style={inColor(trip)} onPointerEnter={(e) => e.pointerType === 'mouse' && onLight(trip.id)} onPointerLeave={() => onLight(null)}>
          <Link className="year-trip-link" to={pathOf(trip)} navigate={navigate}>
            <Trip trip={trip} today={today} />
          </Link>
          {otherDatesOf(trip, today).map((period) => (
            <p key={period.from} className="year-other">
              Or {spanText(period.from, period.to)}
              {period.note !== null && `: ${period.note}`}{' '}
              <button className="btn small" disabled={busy} onClick={() => onMove(trip, period)}>
                Move it there
              </button>
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}

function Trip({ trip, today }: { trip: YearTrip; today: string }) {
  const { name, plan, distanceMeters, climbMeters } = trip;
  const when = whenOf(trip);
  const way = drawingOf(trip.outline, 72, 44);
  const [task] = tasksOf([trip], today);
  const due = task === undefined ? null : dueText(task.todo);
  const off = daysOffOf(trip).length;
  return (
    <>
      <span className="year-when">
        <b>{when.large}</b>
        <small>{when.small}</small>
      </span>
      {way === null ? (
        <span className="year-way">no line yet</span>
      ) : (
        <svg className="year-way" viewBox="0 0 72 44" aria-hidden="true">
          <path d={way.way} />
          {way.gaps !== '' && <path className="gap" d={way.gaps} />}
        </svg>
      )}
      <span className="year-about">
        <b>{name}</b>
        {plan?.summary && <span>{plan.summary}</span>}
        {task !== undefined && (
          <small>
            {due ?? 'To do'}: <em>{task.todo.what}</em>
          </small>
        )}
      </span>
      <span className="year-facts">
        {distanceMeters > 0 && (
          <span>
            <b>{kilometers(distanceMeters)}</b>
            {climbMeters > 0 && `, ${rounded(climbMeters)} m up`}
          </span>
        )}
        <span>{[plan !== null && plan.stages.length > 0 && stagesText(plan.stages), plan?.sleep, off === 0 ? 'no day off' : `${counted(off, 'day', 'days')} off`].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
}
