import { weekday } from '@tkotosz/adventure-kit/words';
import { Rows } from '../ui/parts.tsx';
import type { Meal, MealKind, WaitingDish } from './api.ts';
import { ateOf } from './draft.ts';
import { amountText, kcalText, MEAL_NAMES, timesText } from './words.ts';

type Props = {
  day: string;
  kind: MealKind;
  meal: Meal | undefined;
  /** The dishes that came for this day or the two before it, while nobody ate them: only at lunch. */
  waiting: WaitingDish[];
  busy: boolean;
  onTell: () => void;
  /** Opens the details of a dish that was ordered: for this day, or for another. */
  onLook: (code: string, day?: string) => void;
  onAte: (dish: WaitingDish) => void;
  onNothing: () => void;
};

/** One meal of the day: what it was, the ordered dishes that wait to be eaten, or that nobody told of it yet. */
export function MealCard({ day, kind, meal, waiting, busy, onTell, onLook, onAte, onNothing }: Props) {
  const name = MEAL_NAMES[kind];
  const ofDay = waiting.filter((dish) => dish.day === day);
  const isKnown = meal !== undefined || ofDay.length > 0;
  // the day's own dishes first, then what was left of each day before
  const days = [...new Set([...ofDay, ...waiting].map((dish) => dish.day))];
  const only = waiting.length === 1 ? waiting[0] : null;
  return (
    <section className="card" aria-label={name}>
      <div className="meal-head">
        <h2>{name}</h2>
        {meal !== undefined && meal.lines.length > 0 && <span className="muted">{meal.kcal === null ? 'not known yet' : kcalText(meal.kcal)}</span>}
        <button className="btn small" disabled={busy} onClick={onTell} aria-label={`${isKnown ? 'Change' : 'Add'} ${name.toLowerCase()}`}>
          {isKnown ? 'Change' : 'Add'}
        </button>
      </div>
      {meal !== undefined && (
        <Rows
          empty="Nothing eaten"
          rows={meal.lines.map((line, index) => ({
            key: `${index}:${line.name}`,
            wrap: true,
            title: line.usualMealId === null ? line.name : timesText(line.amount, line.name),
            sub: [line.dishCode, line.usualMealId === null && line.amount !== null && line.unit !== null ? amountText(line.amount, line.unit) : null].filter((part) => part !== null).join(' · ') || undefined,
            end: line.values === null ? '?' : kcalText(line.values.kcal),
            onOpen: line.dishCode === null ? undefined : () => onLook(line.dishCode!, line.dishDay ?? undefined),
          }))}
        />
      )}
      {days.map((from) => (
        <div key={from}>
          <p className="muted waiting-from">{from === day ? 'Ordered, not eaten yet' : `From ${weekday(from)}, not eaten yet`}</p>
          <div className="rows">
            {waiting
              .filter((dish) => dish.day === from)
              .map((dish) => (
                <div className="r" key={dish.code}>
                  <button className="dish link" onClick={() => onLook(dish.code, dish.day)}>
                    {dish.photo !== null && <img className="thumb" src={dish.photo} alt="" loading="lazy" />}
                    <div className="t wrap">
                      <b>{dish.name}</b>
                      <span>{dish.portions === 1 ? dish.code : `${dish.code} · ${amountText(dish.portions, 'PORTION')}`}</span>
                    </div>
                    {dish.kcal !== null && <div className="end">{kcalText(dish.kcal * ateOf(dish))}</div>}
                  </button>
                  {only === null && (
                    <button className="btn small primary" disabled={busy} aria-label={`Ate it: ${dish.name}`} onClick={() => onAte(dish)}>
                      Ate it
                    </button>
                  )}
                </div>
              ))}
          </div>
        </div>
      ))}
      {waiting.length > 0 && (only !== null || meal === undefined) && (
        <div className="opts">
          {only !== null && (
            <button className="btn primary" disabled={busy} onClick={() => onAte(only)}>
              Ate it
            </button>
          )}
          {meal === undefined && (
            <button className="btn quiet" disabled={busy} onClick={onNothing}>
              Nothing eaten
            </button>
          )}
        </div>
      )}
      {meal === undefined && kind !== 'SNACK' && waiting.length === 0 && (
        <p className="muted empty">
          Not entered yet.{' '}
          <button className="btn small quiet" disabled={busy} onClick={onNothing}>
            Nothing eaten
          </button>
        </p>
      )}
    </section>
  );
}
