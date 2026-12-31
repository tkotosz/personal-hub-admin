import { countdown, shortDay, today } from '@tkotosz/adventure-kit/words';
import { Rows } from '../ui/parts.tsx';
import { lunchPath } from './lunches.ts';
import { nextLunch, type OrderedDays } from './ordered.ts';
import { kcalText } from './words.ts';

/** "Today", "Tomorrow", or the day itself. */
function dayName(day: string, now: Date): string {
  const name = countdown(day, today(now));
  return name === 'today' || name === 'tomorrow' ? name[0].toUpperCase() + name.slice(1) : shortDay(day);
}

/** The Home widget "Lunch": the next lunch's dishes, as they were ordered. */
export function LunchRows({ data, now }: { data: OrderedDays; now: Date }) {
  const lunch = nextLunch(data.foodOrderedDays, now);
  if (lunch === null) return <p className="muted empty">Nothing ordered</p>;
  return (
    <>
      <div className="sub">
        {dayName(lunch.day, now)}
        {lunch.kcal !== null && ` · ${kcalText(lunch.kcal)}`}
      </div>
      <Rows
        empty="Nothing ordered"
        rows={lunch.dishes.map((dish) => ({
          key: dish.code,
          to: lunchPath({ day: lunch.day, code: dish.code }),
          lead: dish.photo === null ? <span className="thumb" /> : <img className="thumb" src={dish.photo} alt="" loading="lazy" />,
          wrap: true,
          title: dish.name,
          sub: dish.quantity === 1 ? dish.code : `${dish.code} · ${dish.quantity} portions`,
          end: dish.kcal === null ? undefined : kcalText(dish.kcal * dish.quantity),
        }))}
      />
    </>
  );
}
