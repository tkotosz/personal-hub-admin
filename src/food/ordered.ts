import { addDays, today } from '@tkotosz/adventure-kit/words';

/** A dish ordered from Teletál for a day; its calories are of one portion, null when nobody knows them. */
export type OrderedDish = { code: string; name: string; quantity: number; kcal: number | null; photo: string | null };
export type OrderedDay = { day: string; kcal: number | null; dishes: OrderedDish[] };
export type OrderedDays = { foodOrderedDays: OrderedDay[] };

export const orderedDaysQuery =
  'query LunchOrdered($from: String!, $through: String!) { foodOrderedDays(from: $from, through: $through) { day kcal dishes { code name quantity kcal photo } } }';

/** Today and the next two weeks: a week off does not hide the next lunch. */
export const orderedWindow = (now: Date) => ({ from: today(now), through: addDays(today(now), 14) });

/** From this hour today's lunch is over, and the next one is what matters. */
const LUNCH_IS_OVER = 14;

/** Today's lunch until 14:00, then the next one that is ordered; null when there is none. */
export function nextLunch(days: OrderedDay[], now: Date): OrderedDay | null {
  const from = now.getHours() < LUNCH_IS_OVER ? today(now) : addDays(today(now), 1);
  return days.filter(({ day }) => day >= from).sort((a, b) => a.day.localeCompare(b.day))[0] ?? null;
}
