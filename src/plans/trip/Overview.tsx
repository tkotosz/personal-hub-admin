import { Facts, UpDown, WithLinks, type Fact } from '@tkotosz/adventure-kit/ui';
import { count, counted, kilometers } from '@tkotosz/adventure-kit/words';
import type { ReactNode } from 'react';
import { Link } from '../../ui/Link.tsx';
import type { PlanTodo, TripPlan } from '../api.ts';
import { lossOf, lossOfAll } from '../loss.ts';
import { Rich } from '../text.tsx';
import { filesOf, type Download, type ListedFile } from './files.ts';
import { DoneOnTrail, OnTrail } from './OnTrail.tsx';
import { Call, Fold } from './parts.tsx';
import { DAY_SIGNS, Sign } from './signs.tsx';
import { asChosen, climbFacts, climbText, dateText, datesText, downText, isEmpty, lengthText, nightText, sentence, untitled, whenText, type DayAsChosen, type Done } from './words.ts';
import type { OwnersTools } from './PlanView.tsx';

type Props = {
  plan: TripPlan;
  /** The trip as it was done; null until it is there. */
  trip: Done | null;
  /** The page of the trip: its days are below it. */
  address: string;
  /** What only the owner can do and see; null for a guest. */
  owner: OwnersTools | null;
  /** The day it is. */
  today: string;
  busy: boolean;
  /** The map, where the page has one between its parts. */
  stage: ReactNode;
  navigate: (to: string) => void;
  onFile: (file: Download) => void;
  onPointed: (day: number | null) => void;
};

/** The plan of a trip: what it is, its days, what is to be done, and its files. */
export function Overview({ plan, trip, address, owner, today, busy, stage, navigate, onFile, onPointed }: Props) {
  const { trip: about, head } = plan;
  const isOver = about.state === 'FINISHED';
  const days = plan.days.map(asChosen);
  const nights = days.filter((day) => day.night !== null);
  const files = filesOf(plan);
  const outings = owner?.outings ?? [];
  const storyAddress = owner?.storyAddress ?? null;
  const isOnNow = owner !== null && about.state === 'ONGOING';
  return (
    <>
      <div className="trip-heading">
        <h1>{about.name}</h1>
        <p className="trip-sub">{whenText(about)}</p>
      </div>
      <Totals plan={plan} trip={trip} />
      {head.trail !== null && outings.length > 0 && <DoneOnTrail trail={head.trail} stages={head.stages} outings={outings} navigate={navigate} />}
      {(head.summary !== null || head.people !== null || (head.trail !== null && outings.length === 0)) && (
        <p className="trip-text">
          {[head.summary, head.people].map((text) => text !== null && `${sentence(text)} `)}
          {head.trail !== null && outings.length === 0 && <OnTrail trail={head.trail} stages={head.stages} navigate={owner === null ? null : navigate} />}
        </p>
      )}
      {trip !== null && trip.text !== null && (
        <p className="trip-text">
          <WithLinks text={trip.text} />
        </p>
      )}
      {(isOnNow || storyAddress !== null) && (
        <div className="plan-acts">
          {isOnNow && (
            <Link className="btn main" to={`${address}/today`} navigate={navigate}>
              Today
            </Link>
          )}
          {storyAddress !== null && (
            <Link className="btn" to={storyAddress} navigate={navigate}>
              Photos and notes
            </Link>
          )}
        </div>
      )}
      {head.weather.length > 0 && <Weather weather={head.weather} />}
      {isEmpty(plan) ? (
        <p className="plan-empty">{isOver ? 'Nothing was planned for this trip.' : owner === null ? 'Nothing is planned yet.' : 'Nothing is planned yet. Tell Claude where you want to go and what matters to you: the days, their times and nights, and what is to be done then stand here.'}</p>
      ) : (
        <>
          {stage}
          <section>
            <h2>The days</h2>
            <ol className="plan-days" onPointerLeave={() => onPointed(null)}>
              {days.map((day) => (
                <li key={day.number} onPointerEnter={(e) => e.pointerType === 'mouse' && onPointed(day.number)}>
                  <DayRow day={day} ridden={trip?.days.find(({ number }) => number === day.number)?.distanceMeters ?? 0} isOver={isOver || day.day < today} isToday={day.day === today} to={`${address}/day/${day.number}`} navigate={navigate} />
                </li>
              ))}
            </ol>
          </section>
          {!isOver && <Todos plan={plan} busy={busy} owner={owner} />}
          {(nights.length > 0 || head.tickets.length > 0) && (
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
            </section>
          )}
          {files.length > 0 && <Files files={files} busy={busy} onFile={onFile} />}
          {head.leftBehind.length > 0 && (
            <section>
              <Fold title="Not taken over from the old page" about={count(head.leftBehind.length)}>
                <p className="plan-hint">Found by comparing the two. To go through together: needed or not?</p>
                <ul className="plan-plain">
                  {head.leftBehind.map((what, i) => (
                    <li key={i}>{what}</li>
                  ))}
                </ul>
              </Fold>
            </section>
          )}
        </>
      )}
    </>
  );
}

/** How long, how far and how high. Once something was done, that stands here and what was planned below it. */
function Totals({ plan: { trip: about, days }, trip }: { plan: TripPlan; trip: Done | null }) {
  const plannedLoss = lossOfAll(days.map((day) => asChosen(day).route));
  const isDone = about.state === 'FINISHED' && trip !== null && trip.distanceMeters > 0;
  const { distanceMeters, climb, loss } = isDone ? { distanceMeters: trip.distanceMeters, climb: trip.elevationGainMeters, loss: trip.elevationLossMeters } : { distanceMeters: about.distanceMeters, climb: about.climbMeters, loss: plannedLoss };
  const planned = lengthText(about.distanceMeters, about.climbMeters, plannedLoss);
  const facts: Fact[] = [{ number: count(days.length), text: days.length === 1 ? 'day' : 'days' }, ...(distanceMeters > 0 ? [{ number: kilometers(distanceMeters), text: 'distance' }] : []), ...climbFacts(climb, loss)];
  return (
    <>
      <Facts facts={facts} className="trip-totals" />
      {isDone && planned !== '' && <p className="plan-hint">Planned: {planned}</p>}
    </>
  );
}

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

/** What is to be done: the days off first, as long as they are not approved. What is done is folded, to be taken back. A guest only reads it. */
function Todos({ plan: { trip, head }, busy, owner }: { plan: TripPlan; busy: boolean; owner: OwnersTools | null }) {
  const row = (todo: Omit<PlanTodo, 'id'>, key: string, onChange: (isDone: boolean) => void) => (
    <li key={key}>
      {owner === null ? <i className={todo.isDone ? 'done' : undefined} role="img" aria-label={todo.isDone ? 'Done' : 'Still to do'} /> : <input type="checkbox" aria-label={todo.what} checked={todo.isDone} disabled={busy} onChange={(e) => onChange(e.target.checked)} />}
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
  const off = head.daysOff.length === 0 ? null : row({ what: `Days off approved: ${datesText(trip.from, head.daysOff)}`, note: head.daysOffNote, due: null, dueText: null, isHard: false, phone: null, isDone: head.areDaysOffApproved }, 'days off', (areApproved) => owner?.onDaysOff(areApproved));
  const rows = (isDone: boolean) => [...(head.areDaysOffApproved === isDone && off !== null ? [off] : []), ...head.todos.filter((todo) => todo.isDone === isDone).map((todo) => row(todo, todo.id, (is) => owner?.onTick(todo, is)))];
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

/** What is usual at that time of the year: one place in a line, several in a table. */
function Weather({ weather }: { weather: TripPlan['head']['weather'] }) {
  const placeOf = ({ place, heightMeters }: (typeof weather)[number]) => `${place}${heightMeters === null ? '' : `, ${count(heightMeters)} m`}`;
  if (weather.length === 1) {
    const [{ dayAndNight, coldestNight, dryDays }] = weather;
    return (
      <p className="plan-weather">
        <b>Usual weather</b> in {placeOf(weather[0])}: {[dayAndNight !== null && `${dayAndNight} day and night`, coldestNight !== null && `coldest night ${coldestNight}`, dryDays !== null && `dry days ${dryDays}`].filter(Boolean).join(', ')}
      </p>
    );
  }
  const columns = ([['Day / night', 'dayAndNight'], ['Coldest', 'coldestNight'], ['Dry days', 'dryDays']] as const).filter(([, key]) => weather.some((one) => one[key] !== null));
  return (
    <table className="plan-table plan-weather">
      <thead>
        <tr>
          <th>Usual weather</th>
          {columns.map(([title]) => (
            <th key={title}>{title}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weather.map((one, i) => (
          <tr key={i}>
            <td>{placeOf(one)}</td>
            {columns.map(([title, key]) => (
              <td key={title}>{one[key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Files = ({ files, busy, onFile }: { files: ListedFile[]; busy: boolean; onFile: (file: Download) => void }) => (
  <section>
    <h2>Files</h2>
    <ul className="plan-files" aria-label="Files">
      {files.map((file, i) => (
        <li key={i}>
          <span>
            <b>{file.name}</b>
            {file.about !== null && (
              <small>
                <Rich text={file.about} />
              </small>
            )}
          </span>
          <button type="button" className="plan-chip" aria-label={`Download ${file.name}`} disabled={busy} onClick={() => onFile(file)}>
            <Sign name="down" />
          </button>
        </li>
      ))}
    </ul>
  </section>
);
