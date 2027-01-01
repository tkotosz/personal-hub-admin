import { ICONS, UpDown, WithLinks } from '@tkotosz/adventure-kit/ui';
import { count, counted, kilometers, spanOf } from '@tkotosz/adventure-kit/words';
import { useState, type ReactNode } from 'react';
import type { Spot } from '../../ideas/api.ts';
import { spotPath } from '../../ideas/spots.ts';
import { SiteButton } from '../../site/SiteForm.tsx';
import type { Trip } from '../../trips/api.ts';
import type { DoneOuting } from '../../trails/api.ts';
import { Link } from '../../ui/Link.tsx';
import type { PlanFile, PlanPeriod, PlanTodo, TripPlan } from '../api.ts';
import { lossOf, lossOfAll } from '../loss.ts';
import { Rich } from '../text.tsx';
import { otherDatesOf, spanText } from '../year/year.ts';
import { gpxFilesOf } from './files.ts';
import { OnTrail } from './OnTrail.tsx';
import { Call, Fold } from './parts.tsx';
import { DAY_SIGNS, Sign } from './signs.tsx';
import { asChosen, climbText, dateText, datesText, downText, isEmpty, markOf, newsOf, nightText, untitled, type DayAsChosen } from './words.ts';

type Props = {
  plan: TripPlan;
  /** The trip as it was done; null until it is there. */
  trip: Trip | null;
  /** What was done on it and is part of its trail. */
  outings: DoneOuting[];
  /** All ideas, which know their names; undefined while they are not there. */
  spots: Spot[] | undefined;
  /** The day it is. */
  today: string;
  busy: boolean;
  /** The map, where the page has one between its parts. */
  stage: ReactNode;
  /** The button that saves the plan as a file. */
  takeAlong: ReactNode;
  navigate: (to: string) => void;
  onTick: (todo: PlanTodo, isDone: boolean) => void;
  onDaysOff: (areApproved: boolean) => void;
  /** Makes one of its other dates the dates of the trip. */
  onMove: (to: PlanPeriod) => void;
  onShare: () => void;
  /** Opens the page of the trip, which is the one that can be on the owner's site. */
  onSite: () => void;
  onGpx: () => void;
  onFile: (file: PlanFile) => void;
  onPointed: (day: number | null) => void;
};

const STATES = { PLANNED: 'Planned', ONGOING: 'Under way', FINISHED: 'Finished' };

/** The plan of a trip: what it is, its days, what is to be done and is not settled, and folded all else. */
export function Overview({ plan, trip, outings, spots, today, busy, stage, takeAlong, navigate, onTick, onDaysOff, onMove, onShare, onSite, onGpx, onFile, onPointed }: Props) {
  const { trip: about, head } = plan;
  const isOver = about.state === 'FINISHED';
  const days = plan.days.map(asChosen);
  const nights = days.filter((day) => day.night !== null);
  // one that was removed since is left out
  const ideas = head.ideas.map(({ id }) => ({ id, name: spots?.find((spot) => spot.id === id)?.name })).filter(({ name }) => spots === undefined || name !== undefined);
  return (
    <>
      <h1>{about.name}</h1>
      {head.summary !== null && <p className="plan-lead">{head.summary}</p>}
      {trip !== null && trip.text !== null && (
        <p className="trip-text">
          <WithLinks text={trip.text} />
        </p>
      )}
      <Numbers plan={plan} trip={trip} />
      {otherDatesOf(about, today).map((other) => (
        <p key={other.from} className="plan-other">
          Or {spanText(other.from, other.to)}
          {other.note !== null && `: ${other.note}`}{' '}
          <button type="button" className="btn small" disabled={busy} onClick={() => onMove(other)}>
            Move it there
          </button>
        </p>
      ))}
      {head.trail !== null && <OnTrail trail={head.trail} stages={head.stages} outings={outings} navigate={navigate} />}
      {head.people !== null && <p className="plan-hint">{head.people}</p>}
      <div className="plan-acts">
        {about.state === 'ONGOING' && (
          <Link className="btn main" to={`/trips/${encodeURIComponent(about.id)}/today`} navigate={navigate}>
            Today
          </Link>
        )}
        <button type="button" className="btn" disabled={trip === null} onClick={onShare}>
          {ICONS.share} {trip?.share == null ? 'Share' : 'Shared'}
        </button>
        {trip !== null && (trip.site !== null || outings.length > 0) && <SiteButton isOn={trip.site !== null} onClick={onSite} />}
        {gpxFilesOf(plan).length > 0 && (
          <button type="button" className="btn" disabled={busy} onClick={onGpx}>
            <Sign name="down" /> GPX files
          </button>
        )}
        {!isOver && !isEmpty(plan) && takeAlong}
      </div>
      {!isOver && <News plan={plan} />}
      {isEmpty(plan) ? (
        <p className="plan-empty">{isOver ? 'Nothing was planned for this trip.' : 'Nothing is planned yet. Tell Claude where you want to go and what matters to you: the days, their times and nights, and what is to be done then stand here.'}</p>
      ) : (
        <>
          {stage}
          <section>
            <h2>The days</h2>
            <ol className="plan-days" onPointerLeave={() => onPointed(null)}>
              {days.map((day) => (
                <li key={day.number} onPointerEnter={(e) => e.pointerType === 'mouse' && onPointed(day.number)}>
                  <DayRow day={day} ridden={trip?.days.find(({ number }) => number === day.number)?.distanceMeters ?? 0} isOver={isOver || day.day < today} isToday={day.day === today} to={`/trips/${encodeURIComponent(about.id)}/day/${day.number}`} navigate={navigate} />
                </li>
              ))}
            </ol>
          </section>
          {!isOver && <Todos plan={plan} busy={busy} onTick={onTick} onDaysOff={onDaysOff} />}
          {head.open.length > 0 && !isOver && (
            <section>
              <h2>Not settled yet</h2>
              <ul className="plan-plain">
                {head.open.map(({ what, note }, i) => (
                  <li key={i}>
                    <Rich text={what} />
                    {note !== null && (
                      <small>
                        <Rich text={note} />
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section>
            {nights.length > 0 && (
              <Fold title="Where you sleep" about={counted(nights.length, 'night', 'nights')}>
                <Nights days={nights} />
              </Fold>
            )}
            {head.tickets.length > 0 && (
              <Fold title="Tickets" about={count(head.tickets.length)}>
                <ul className="plan-plain">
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
              </Fold>
            )}
            {head.pack.length > 0 && (
              <Fold title="To pack" about="besides the usual">
                <p className="plan-hint">
                  The usual things are in your <Link className="" to="/inventory/kits" navigate={navigate}>kits</Link>. For this trip also:
                </p>
                <ul className="plan-plain">
                  {head.pack.map((what, i) => (
                    <li key={i}>{what}</li>
                  ))}
                </ul>
              </Fold>
            )}
            {head.weather.length > 0 && (
              <Fold title="Weather" about="what is usual then">
                <Weather weather={head.weather} />
              </Fold>
            )}
            {head.files.length > 0 && (
              <Fold title="Files" about={count(head.files.length)}>
                <ul className="plan-plain">
                  {head.files.map((file, i) => (
                    <li key={i}>
                      <button type="button" className="plan-link" disabled={busy} onClick={() => onFile(file)}>
                        {file.name}
                      </button>
                      {file.note !== null && (
                        <small>
                          <Rich text={file.note} />
                        </small>
                      )}
                    </li>
                  ))}
                </ul>
              </Fold>
            )}
            {(ideas.length > 0 || head.log.length > 0) && (
              <Fold title="Where this comes from">
                <ul className="plan-plain">
                  {ideas.map(({ id, name }) => (
                    <li key={id}>
                      <Link className="plan-link" to={spotPath(id)} navigate={navigate}>
                        {name ?? 'An idea you saved'}
                      </Link>
                      {name !== undefined && <small>An idea you saved</small>}
                    </li>
                  ))}
                  {head.log.map(({ day, text }, i) => (
                    <li key={i}>
                      {text}
                      <small>{dateText(day)}</small>
                    </li>
                  ))}
                </ul>
              </Fold>
            )}
            {head.leftBehind.length > 0 && (
              <Fold title="Not taken over from the old page" about={count(head.leftBehind.length)}>
                <p className="plan-hint">Found by comparing the two. To go through together: needed or not?</p>
                <ul className="plan-plain">
                  {head.leftBehind.map((what, i) => (
                    <li key={i}>{what}</li>
                  ))}
                </ul>
              </Fold>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** When, how far and how high, and how it is spent. Once something was done, that stands first and the plan beside it. */
function Numbers({ plan: { trip: about, head, days }, trip }: { plan: TripPlan; trip: Trip | null }) {
  const isDone = about.state === 'FINISHED' && trip !== null && trip.distanceMeters > 0;
  const onFoot = days.filter(({ kind }) => kind === 'HIKE').length;
  const spent = about.rideDayCount > 0 ? `${counted(about.rideDayCount, 'day', 'days')} of riding` : onFoot > 0 ? `${counted(onFoot, 'day', 'days')} on foot` : 'planned';
  const daysOff = head.daysOff.length === 0 ? null : `${counted(head.daysOff.length, 'day', 'days')} off work`;
  const plannedLoss = lossOfAll(days.map((day) => asChosen(day).route));
  const facts: Figure[] = [[spanOf(about.from, about.to), head.areDatesSettled || about.state !== 'PLANNED' ? STATES[about.state] : 'Only a possibility']];
  if (isDone) {
    facts.push([kilometers(trip.distanceMeters), about.distanceMeters > 0 ? `done, ${kilometers(about.distanceMeters)} planned` : 'done']);
    const [down, plannedDown] = [downText(trip.elevationLossMeters), downText(plannedLoss)];
    const [climb, planned] = [climbText(trip.elevationGainMeters), climbText(about.climbMeters)];
    if (about.climbMeters === 0) facts.push(...climbFigures(trip.elevationGainMeters, trip.elevationLossMeters));
    else facts.push([down === null ? climb : <UpDown up={climb} down={down} />, plannedDown === null ? `climbing, ${planned} planned` : <>planned <UpDown up={planned} down={plannedDown} /></>]);
  } else {
    if (about.distanceMeters > 0) facts.push([kilometers(about.distanceMeters), spent]);
    facts.push(...climbFigures(about.climbMeters, plannedLoss));
  }
  if (head.sleep !== null) facts.push([head.sleep, daysOff ?? 'no day off']);
  else if (daysOff !== null) facts.push([count(head.daysOff.length), head.daysOff.length === 1 ? 'day off work' : 'days off work']);
  return <Figures facts={facts} />;
}

/** How far up, and beside it how far down. What there is none of says nothing. */
export function climbFigures(climbMeters: number, lossMeters: number | null): Figure[] {
  const down = downText(lossMeters);
  if (climbMeters === 0) return down === null ? [] : [[down, 'down']];
  return [down === null ? [climbText(climbMeters), 'climbing'] : [<UpDown up={climbText(climbMeters)} down={down} stacks />, 'up and down']];
}

/** What it is, and what it is called. */
export type Figure = [ReactNode, ReactNode];
export const Figures = ({ facts }: { facts: Figure[] }) => (
  <dl className="plan-figures">
    {facts.map(([value, name], i) => (
      <div key={i}>
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

function DayRow({ day, ridden, isOver, isToday, to, navigate }: { day: DayAsChosen; ridden: number; isOver: boolean; isToday: boolean; to: string; navigate: (to: string) => void }) {
  const { route, kind } = day;
  const meters = route?.distanceMeters ?? 0;
  const sign = day.version === 0 ? undefined : DAY_SIGNS[kind];
  const climb = route !== null && route.climbMeters > 0 ? climbText(route.climbMeters) : null;
  const down = route === null ? null : downText(lossOf(route));
  return (
    <Link className={[kind !== 'RIDE' && kind !== 'HIKE' && 'quiet', isToday && 'today'].filter(Boolean).join(' ')} to={to} navigate={navigate}>
      <span className="date">
        <small>{new Date(`${day.day}T00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</small>
        <b>{Number(day.day.slice(8))}</b>
      </span>
      <span>
        <b>{day.title ?? untitled(isOver)}</b>
        {ridden > 0 ? meters > 0 && <small>Planned {kilometers(meters)}</small> : day.brief !== null && !isOver && <small>{day.brief}</small>}
        {day.open.length > 0 && !isOver && <small className="open">Not settled yet</small>}
      </span>
      <span className="far">
        {ridden > 0 ? (
          kilometers(ridden)
        ) : meters > 0 ? (
          <>
            {kilometers(meters)}
            {(climb ?? down) !== null && <small>{down === null ? climb : <UpDown up={climb} down={down} stacks />}</small>}
          </>
        ) : (
          sign !== undefined && <Sign name={sign} />
        )}
      </span>
    </Link>
  );
}

/** What is to be done: the days off first, as long as they are not approved. What is done is folded, to be taken back. */
function Todos({ plan: { trip, head }, busy, onTick, onDaysOff }: { plan: TripPlan; busy: boolean; onTick: Props['onTick']; onDaysOff: Props['onDaysOff'] }) {
  const row = (todo: Omit<PlanTodo, 'id'>, key: string, onChange: (isDone: boolean) => void) => (
    <li key={key}>
      <input type="checkbox" aria-label={todo.what} checked={todo.isDone} disabled={busy} onChange={(e) => onChange(e.target.checked)} />
      <div>
        <b>{todo.what}</b>
        {todo.note !== null && (
          <p>
            <Rich text={todo.note} />
          </p>
        )}
        {(todo.dueText !== null || todo.due !== null) && <small className={todo.isHard ? 'hard' : ''}>{todo.dueText ?? dateText(todo.due!)}</small>}
      </div>
      <Call phone={todo.phone} />
    </li>
  );
  const off = head.daysOff.length === 0 ? null : row({ what: `Days off approved: ${datesText(trip.from, head.daysOff)}`, note: head.daysOffNote, due: null, dueText: null, isHard: false, phone: null, isDone: head.areDaysOffApproved }, 'days off', onDaysOff);
  const rows = (isDone: boolean) => [...(head.areDaysOffApproved === isDone && off !== null ? [off] : []), ...head.todos.filter((todo) => todo.isDone === isDone).map((todo) => row(todo, todo.id, (is) => onTick(todo, is)))];
  const [todo, done] = [rows(false), rows(true)];
  if (todo.length + done.length === 0) return null;
  return (
    <section>
      <h2>To do</h2>
      {todo.length > 0 && <ul className="plan-todos">{todo}</ul>}
      {done.length > 0 && (
        <Fold title={todo.length === 0 ? 'All done' : 'Done'} about={count(done.length)}>
          <ul className="plan-todos">{done}</ul>
        </Fold>
      )}
    </section>
  );
}

function Nights({ days }: { days: DayAsChosen[] }) {
  return (
    <table className="plan-table">
      <tbody>
        {days.map(({ number, day, night }) => (
          <tr key={number}>
            <td>{dateText(day)}</td>
            <td>
              {night!.name}
              {nightText(night!) !== '' && <small>{nightText(night!)}</small>}
            </td>
            <td>
              <Call phone={night!.phone} label="Call" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Weather({ weather }: { weather: TripPlan['head']['weather'] }) {
  return (
    <table className="plan-table">
      <thead>
        <tr>
          <th>Place</th>
          <th>Day / night</th>
          <th>Coldest night</th>
          <th>Dry days</th>
        </tr>
      </thead>
      <tbody>
        {weather.map(({ place, heightMeters, dayAndNight, coldestNight, dryDays }, i) => (
          <tr key={i}>
            <td>
              {place}
              {heightMeters !== null && <small>{count(heightMeters)} m</small>}
            </td>
            <td>{dayAndNight}</td>
            <td>{coldestNight}</td>
            <td>{dryDays}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What changed since the owner last said they saw it, which this browser remembers. */
function News({ plan: { trip, head } }: { plan: TripPlan }) {
  const key = `plan.seen.${trip.id}`;
  const [seen, setSeen] = useState(() => localStorage.getItem(key));
  const news = newsOf(head.log, seen);
  if (news.length === 0) return null;
  const markSeen = () => {
    localStorage.setItem(key, markOf(news[0]));
    setSeen(markOf(news[0]));
  };
  return (
    <section className="plan-news" aria-label="Changed since you last looked">
      <h2>
        Changed since you last looked
        <button type="button" onClick={markSeen}>
          Seen
        </button>
      </h2>
      <ul>
        {news.map((entry, i) => (
          <li key={i}>{entry.text}</li>
        ))}
      </ul>
    </section>
  );
}
