import { useCallback, useEffect, useState } from 'react';
import { ErrorNote, Facts, Sheet } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { allergensText, getLunch, lunchDay, nutritionText, type LunchDetails, type LunchKey } from './lunches.ts';
import { forintsText, kcalText } from './words.ts';

type Props = { lunch: LunchKey; token: string; onSessionExpired: () => void; onClose: () => void; onDay?: (day: string) => void };

/** Everything known of a dish that was ordered: what is in it, and what it cost. */
export function LunchSheet({ lunch: { day, code }, token, onSessionExpired, onClose, onDay }: Props) {
  const { error, run } = useApi(onSessionExpired);
  const [dish, setDish] = useState<LunchDetails | null | undefined>(undefined);
  const load = useCallback(() => run(async () => setDish(await getLunch(token, { day, code }))), [run, token, day, code]);
  useEffect(() => void load(), [load]);

  return (
    <Sheet title={dish?.name ?? 'Lunch'} onClose={onClose}>
      <ErrorNote message={error} onRetry={() => void load()} />
      {dish === undefined && error === null && <p className="muted">Loading…</p>}
      {dish === null && <p className="muted">Nothing with the code {code} was ordered for {lunchDay(day)}.</p>}
      {dish != null && (
        <>
          <Facts
            facts={[
              ['Day', lunchDay(day)],
              ['Calories', dish.kcal === null ? 'not known' : `${kcalText(dish.kcal)}${dish.quantity === 1 ? '' : ' a portion'}`],
              ['Price', `${forintsText(dish.price)}${dish.quantity === 1 ? '' : ` for ${dish.quantity} portions`}`],
              ['Code', dish.code],
              ["Week's menu", dish.menu],
            ]}
          />
          {dish.details === 'PENDING' && <p className="muted">What is in it is being looked up at Teletál.</p>}
          {dish.details === 'NONE' && <p className="muted">Teletál has no page that says what is in it.</p>}
          {dish.courses.map((course, index) => (
            <section key={index} className="course" aria-label={course.name}>
              <h3>
                {course.name}
                {dish.courses.length > 1 && <span className="muted"> {kcalText(course.kcal)}</span>}
              </h3>
              {course.photo !== null && <img className="preview" src={course.photo} alt="" loading="lazy" />}
              <Facts
                facts={[
                  ['Nutrition', nutritionText(course.nutrition)],
                  ['Allergens', allergensText(course.allergens)],
                  ['Ingredients', course.ingredients],
                ]}
              />
            </section>
          ))}
          {onDay !== undefined && (
            <div className="opts">
              <button className="btn" onClick={() => onDay(day)}>
                Open the day
              </button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
