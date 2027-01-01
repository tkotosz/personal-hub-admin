import { useState, type CSSProperties } from 'react';
import { Link } from '../../ui/Link.tsx';
import type { YearTrip } from '../api.ts';
import { askedText, asksOf, tripColor, datesText, daysOffOf, dueText, taskKey, tasksOf, type Task } from './year.ts';

type Props = {
  trips: YearTrip[];
  today: string;
  onTick: (task: Task, isDone: boolean) => void;
  onApprove: (trip: YearTrip, isApproved: boolean) => void;
  navigate: (to: string) => void;
};

/** What is next to do for any of the trips, to tick here. The days off of all trips are one thing to ask for, ticked per trip. */
export function NextToDo({ trips, today, onTick, onApprove, navigate }: Props) {
  // there is room for more beside the calendar
  const [isWide] = useState(() => matchMedia('(min-width: 900px)').matches);
  const few = isWide ? 7 : 4;
  const [isWhole, setIsWhole] = useState(false);
  // what was ticked just now stays until the page is opened again: a slip is taken back where it was made
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [hasApproved, setHasApproved] = useState(false);
  const asks = asksOf(trips, today);
  const isAsking = asks.length > 0 && (hasApproved || asks.some((trip) => !trip.plan?.areDaysOffApproved));
  const tasks = tasksOf(trips, today, ticked);
  const all = tasks.length + Number(isAsking);
  if (all === 0) return null;
  return (
    <section className="year-todo" aria-label="Next to do">
      <div className="year-head">
        <h2>Next to do</h2>
      </div>
      <ul>
        {isAsking && (
          <li className="year-ask">
            <i />
            <div>
              <b>Ask for your days off: {askedText(asks)}</b>
              <small>tick what is approved</small>
              <details open={isWide}>
                <summary>Which days</summary>
                {asks.map((trip) => (
                  <label key={trip.id}>
                    <input
                      type="checkbox"
                      checked={trip.plan?.areDaysOffApproved ?? false}
                      onChange={(e) => {
                        setHasApproved(true);
                        onApprove(trip, e.target.checked);
                      }}
                    />
                    <span>
                      {datesText(daysOffOf(trip))}
                      <small>
                        {trip.name}
                        {trip.plan?.daysOffNote && `. ${trip.plan.daysOffNote}`}
                      </small>
                    </span>
                  </label>
                ))}
              </details>
            </div>
          </li>
        )}
        {(isWhole ? tasks : tasks.slice(0, few - Number(isAsking))).map((task) => {
          const { trip, todo } = task;
          const due = dueText(todo);
          return (
            <li key={taskKey(task)}>
              <input
                type="checkbox"
                aria-label={todo.what}
                checked={todo.isDone}
                onChange={(e) => {
                  setTicked(new Set([...ticked, taskKey(task)]));
                  onTick(task, e.target.checked);
                }}
              />
              <div>
                <b>{todo.what}</b>
                <small style={{ '--trip': tripColor(trip) } as CSSProperties}>
                  {due !== null && (
                    <>
                      <span className={todo.isHard ? 'hard' : undefined}>{due}</span> ·{' '}
                    </>
                  )}
                  <Link className="year-of" to={`/trips/${encodeURIComponent(trip.id)}`} navigate={navigate}>
                    {trip.name}
                  </Link>
                </small>
              </div>
            </li>
          );
        })}
      </ul>
      {all > few && (
        <button className="year-more" onClick={() => setIsWhole(!isWhole)}>
          {isWhole ? 'Only the next ones' : `All ${all}, by date`}
        </button>
      )}
    </section>
  );
}
