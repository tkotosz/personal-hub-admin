import { shortDay, today } from '../ui/days.ts';
import type { Burned, FoodDay } from './api.ts';
import { leftOf, leftText, targetOf } from './balance.ts';
import { kcalText, missingText } from './words.ts';

export type Calories = { foodDays: Pick<FoodDay, 'day' | 'missing' | 'complete' | 'goal' | 'values'>[]; burned?: Burned };

/** Today's calories for Home: what is left first, then what was eaten, the target and what was burned so far. */
export function CaloriesCard({ data, now }: { data: Calories; now: Date }) {
  const day = data.foodDays[0];
  if (day === undefined) return <p className="muted empty">Nothing known</p>;
  const isToday = day.day === today(now);
  const { burned } = data;
  const target = targetOf(day.goal, burned);
  const left = leftOf({ ...day, meals: [] }, target, today(now));
  const stats: [string, string][] = [
    ...(left === null ? [] : [[kcalText(day.values.kcal), 'eaten'] as [string, string]]),
    ...(target === null ? [] : [[kcalText(target), 'to eat'] as [string, string]]),
    ...(burned?.total == null ? [] : [[kcalText(burned.total), isToday ? 'burned so far' : 'burned'] as [string, string]]),
  ];
  // an answer kept from the day before says whose it is, until today's comes
  const notes = [isToday ? null : shortDay(day.day), missingText(day.missing), day.complete ? null : 'The calories of something are not known yet'];
  return (
    <>
      <div className="big">{left === null ? `${kcalText(day.values.kcal)} eaten` : leftText(left)}</div>
      {target !== null && target > 0 && (
        <div className={left !== null && left < 0 ? 'eaten-bar over' : 'eaten-bar'}>
          <div style={{ width: `${Math.min(100, (day.values.kcal / target) * 100)}%` }} />
        </div>
      )}
      <div className="stats">
        {stats.map(([value, name]) => (
          <div key={name}>
            <b>{value}</b>
            <span>{name}</span>
          </div>
        ))}
      </div>
      {notes.map((note) => note !== null && <div className="sub" key={note}>{note}</div>)}
    </>
  );
}
