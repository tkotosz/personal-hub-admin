import { count, counted, weekday } from '@tkotosz/adventure-kit/words';
import type { PlanTodo, TripPlan } from '../../api.ts';
import { lossOf, lossOfAll } from '../../loss.ts';
import { Rich } from '../../text.tsx';
import type { RoadDay } from '../choices.ts';
import { DrawnLine } from '../DrawnLine.tsx';
import { Call, Section, UpAndDown } from '../parts.tsx';
import { inColor, type RoadLinks } from '../RoadView.tsx';
import { DAY_SIGNS, Sign } from '../signs.tsx';
import { dayMonth, titleOf } from '../words.ts';

const dueText = ({ due, dueText: words }: PlanTodo): string | null => words ?? (due === null ? null : dayMonth(due));
const short = (day: string) => `${weekday(day).slice(0, 3)} ${Number(day.slice(8))}`;

type Props = { plan: TripPlan; days: RoadDay[]; savedOn: string; links: RoadLinks; today: string | null; now: number | null; packed: string[]; onPack: (packed: string[]) => void };

/** The trip as a whole, in the file to take along. */
export function Overview({ plan, days, savedOn, links, today, now, packed, onPack }: Props) {
  const { trip, head } = plan;
  const sum = (of: 'distanceMeters' | 'climbMeters') => days.reduce((all, day) => all + (day.route?.[of] ?? 0), 0);
  const down = lossOfAll(days.map((day) => day.route));
  const moving = days.filter((day) => (day.kind === 'RIDE' || day.kind === 'HIKE') && day.title !== null);
  const todos = head.todos.filter((todo) => !todo.isDone);
  const nights = days.flatMap((day) => (day.night === null ? [] : [{ day, night: day.night }]));
  return (
    <div className="road plain" style={inColor(plan)}>
      <main tabIndex={-1}>
        <h1>{trip.name}</h1>
        {head.summary !== null && <p>{head.summary}</p>}
        <dl className="figures">
          <div>
            <dt>{counted(days.length, 'day', 'days')}</dt>
            <dd>{trip.from.slice(0, 7) === trip.to.slice(0, 7) ? `${Number(trip.from.slice(8))} – ${dayMonth(trip.to)}` : `${dayMonth(trip.from)} – ${dayMonth(trip.to)}`}</dd>
          </div>
          {sum('distanceMeters') > 0 && (
            <div>
              <dt>{counted(moving.length, 'day', 'days')} on the way</dt>
              <dd className="num">{count(sum('distanceMeters') / 1000)} km</dd>
            </div>
          )}
          {(sum('climbMeters') > 0 || !!down) && (
            <div>
              <dt>climbing</dt>
              <dd className="num">
                <UpAndDown up={sum('climbMeters')} down={down} />
              </dd>
            </div>
          )}
          {head.sleep !== null && (
            <div>
              <dt>nights</dt>
              <dd>{head.sleep}</dd>
            </div>
          )}
        </dl>
        <p className="hint">Taken along on {dayMonth(savedOn)}. Everything is in this file but the map: you see the line drawn. Links with ↗ need a network.</p>
        {today !== null && (
          <div className="acts">
            <a className="btn main" href={today}>
              Today
            </a>
          </div>
        )}
        <div className="line">
          <DrawnLine days={days} label="The line of the trip" />
        </div>
        <Section title="The days">
          <ol className="days">
            {days.map((day) => (
              <li key={day.number}>
                <a href={links.day(day.number)} aria-current={day.number === now ? 'date' : undefined}>
                  <span className="dt">
                    <small>{weekday(day.day).slice(0, 3)}</small>
                    <b className="num">{Number(day.day.slice(8))}</b>
                  </span>
                  <span>
                    <b>{titleOf(day)}</b>
                    {day.brief !== null && <small>{day.brief}</small>}
                    {day.open.length > 0 && <small className="not-yet">Not settled yet</small>}
                  </span>
                  <span className="far num">
                    {day.route !== null && day.route.distanceMeters > 0 ? (
                      <>
                        {count(day.route.distanceMeters / 1000)} km
                        <small>
                          <UpAndDown up={day.route.climbMeters} down={lossOf(day.route)} />
                        </small>
                      </>
                    ) : (
                      day.version > 0 && DAY_SIGNS[day.kind] !== undefined && <Sign of={DAY_SIGNS[day.kind]!} />
                    )}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </Section>
        {todos.length > 0 && (
          <Section title="To do">
            <ul className="rows">
              {todos.map((todo) => (
                <li key={todo.id}>
                  <b>{todo.what}</b>
                  {todo.note !== null && (
                    <p>
                      <Rich text={todo.note} />
                    </p>
                  )}
                  {dueText(todo) !== null && <small className={todo.isHard ? 'not-yet' : undefined}>{dueText(todo)}</small>}
                  <Call phone={todo.phone} />
                </li>
              ))}
            </ul>
          </Section>
        )}
        {head.open.length > 0 && (
          <Section title="Not settled yet">
            <ul className="rows">
              {head.open.map(({ what, note }, i) => (
                <li key={i}>
                  <b>
                    <Rich text={what} />
                  </b>
                  {note !== null && (
                    <p>
                      <Rich text={note} />
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {nights.length > 0 && (
          <Section title="Where you sleep">
            <ul className="rows beside">
              {nights.map(({ day, night }) => (
                <li key={day.number}>
                  <span className="num">{short(day.day)}</span>
                  <span>
                    {night.name}
                    {(night.isBooked || night.season !== null) && <small>{night.isBooked ? 'Booked' : `Open: ${night.season}`}</small>}
                  </span>
                  <Call phone={night.phone} label="Call" />
                </li>
              ))}
            </ul>
          </Section>
        )}
        {head.tickets.length > 0 && (
          <Section title="Tickets">
            <ul className="rows">
              {head.tickets.map(({ what, note, state }, i) => (
                <li key={i}>
                  <b>{what}</b>
                  {note !== null && (
                    <p>
                      <Rich text={note} />
                    </p>
                  )}
                  {state !== null && (
                    <small>
                      <Rich text={state} />
                    </small>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {head.pack.length > 0 && (
          <Section title="To pack">
            <p className="hint">Besides the usual things:</p>
            <ul className="pack">
              {head.pack.map((thing) => (
                <li key={thing}>
                  <label>
                    <input type="checkbox" checked={packed.includes(thing)} onChange={(e) => onPack(e.target.checked ? [...packed, thing] : packed.filter((one) => one !== thing))} />
                    {thing}
                  </label>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {head.weather.length > 0 && (
          <Section title="Weather">
            <ul className="rows">
              {head.weather.map(({ place, heightMeters, dayAndNight, coldestNight, dryDays }) => (
                <li key={place}>
                  <b>{place}</b>
                  {heightMeters !== null && ` · ${count(heightMeters)} m`}
                  <small>{[dayAndNight !== null && `day and night ${dayAndNight}`, coldestNight !== null && `coldest night ${coldestNight}`, dryDays !== null && `dry days ${dryDays}`].filter(Boolean).join(' · ')}</small>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>
    </div>
  );
}
