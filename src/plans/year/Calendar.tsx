import { useRef, useState, type CSSProperties } from 'react';
import type { YearTrip } from '../api.ts';
import { holidaysOf } from './holidays.ts';
import { tripColor, daysOfMonth, isOver, marksOf, MONTHS, otherDatesOf, tripDays, weekdayOf, type TripDay } from './year.ts';

/** On a phone this many months are shown at a time. */
const AT_A_TIME = 4;

type Props = {
  year: number;
  trips: YearTrip[];
  today: string;
  /** The trip that stands out, in the list as well. */
  lit: string | null;
  onLight: (id: string | null) => void;
  navigate: (to: string) => void;
};

/** A day of a planned trip leads to its page, any other to the trip. */
const pathOf = ({ trip, number }: TripDay, today: string): string =>
  `/trips/${encodeURIComponent(trip.id)}${number === null || trip.plan === null || isOver(trip, today) ? '' : `/day/${number}`}`;

/** The year as small months: trips, days off, free weekends and public holidays. On a phone four months at a time, from this month on. */
export function Calendar({ year, trips, today, lit, onLight, navigate }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [days, holidays] = [tripDays(trips, today), holidaysOf(year)];
  // what is over is not shown on a phone
  const begin = today.startsWith(`${year}-`) ? Number(today.slice(5, 7)) - 1 : 0;
  const pages = Array.from({ length: Math.ceil((12 - begin) / AT_A_TIME) }, (_, i) => Array.from({ length: Math.min(AT_A_TIME, 12 - begin - i * AT_A_TIME) }, (_, k) => begin + i * AT_A_TIME + k));
  const short = (month: number) => MONTHS[month].slice(0, 3);
  const nameOf = (months: number[]) => (months.length === 1 ? short(months[0]) : `${short(months[0])} – ${short(months.at(-1)!)}`);

  const dayIn = (day: string) => {
    const on = days.get(day);
    const className = ['year-day', ...marksOf(day, days, holidays, today), ...(on !== undefined && on.trip.id === lit ? ['lit'] : [])].join(' ');
    if (on === undefined) return <span key={day} className={className}>{Number(day.slice(8))}</span>;
    const to = pathOf(on, today);
    return (
      <a
        key={day}
        className={className}
        style={{ '--trip': tripColor(on.trip) } as CSSProperties}
        href={to}
        title={on.trip.name}
        // the list has them all, too
        tabIndex={-1}
        onClick={(e) => {
          e.preventDefault();
          navigate(to);
        }}
        onPointerEnter={(e) => e.pointerType === 'mouse' && onLight(on.trip.id)}
        onPointerLeave={() => onLight(null)}
      >
        {Number(day.slice(8))}
      </a>
    );
  };
  const monthOf = (month: number) => {
    const all = daysOfMonth(year, month);
    return (
      <div key={month} className="year-month" role="group" aria-label={MONTHS[month]}>
        <h3>{MONTHS[month]}</h3>
        <div className="year-days">
          {Array.from({ length: weekdayOf(all[0]) }, (_, i) => (
            <i key={i} />
          ))}
          {all.map(dayIn)}
        </div>
      </div>
    );
  };

  return (
    <section className="year-calendar" aria-label={`The year ${year}`}>
      <div className="year-tabs" role="group" aria-label="Months">
        {pages.map((months, i) => (
          <button
            key={months[0]}
            aria-pressed={i === page}
            onClick={() => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
          >
            {nameOf(months)}
          </button>
        ))}
      </div>
      <div ref={strip} className={lit === null ? 'year-months' : 'year-months has-lit'} onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {begin > 0 && <div className="year-four gone">{Array.from({ length: begin }, (_, month) => monthOf(month))}</div>}
        {pages.map((months) => (
          <div key={months[0]} className="year-four">
            {months.map(monthOf)}
          </div>
        ))}
      </div>
      <p className="year-key">
        <span><i className="free" />free weekend</span>
        <span><i className="off" />day off work</span>
        <span><i className="work" />working from there</span>
        {trips.some((trip) => trip.plan?.areDatesSettled === false || otherDatesOf(trip, today).length > 0) && <span><i className="perhaps" />perhaps</span>}
        <span><i className="holiday">31</i>public holiday</span>
      </p>
    </section>
  );
}
