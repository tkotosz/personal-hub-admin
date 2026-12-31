import { addDays, mondayOf } from '@tkotosz/adventure-kit/words';
import type { Burned, DaySum } from './api.ts';
import { targetOf } from './balance.ts';

/** Days put together into weeks. Pure, so unit-tested. */

/** `whole`: every meal is told and known. `partly`: only some of it, such as the lunch. */
export type DayState = 'whole' | 'partly' | 'nothing' | 'to come';
export type WeekDay = { day: string; state: DayState; kcal: number; lunchOnly: boolean; target: number | null; burned: number | null };
/** The averages are of the week's whole days that are over: a day half entered would look like one of eating little. */
export type FoodWeek = { monday: string; days: WeekDay[]; wholeDays: number; eaten: number | null; target: number | null; burned: number | null; lunches: number; spent: number };

const averageOf = (values: (number | null)[]): number | null => {
  const known = values.filter((value) => value !== null);
  return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0) / known.length;
};

function dayOf(sum: DaySum, burned: Burned | undefined, now: string): WeekDay {
  const state = sum.day > now ? 'to come' : sum.meals.length === 0 ? 'nothing' : sum.missing.length === 0 && sum.complete ? 'whole' : 'partly';
  return { day: sum.day, state, kcal: sum.values.kcal, lunchOnly: sum.meals.length === 1 && sum.meals[0].kind === 'LUNCH', target: targetOf(sum.goal, burned), burned: burned?.total ?? null };
}

/** The weeks of these days, the first one first; the days start on a Monday. */
export function weeksOf(sums: DaySum[], burned: Burned[], ordered: { day: string; price: number }[], now: string): FoodWeek[] {
  const burnedOn = new Map(burned.map((one) => [one.day, one]));
  const weeks = new Map<string, WeekDay[]>();
  for (const sum of sums) {
    const monday = mondayOf(sum.day);
    weeks.set(monday, [...(weeks.get(monday) ?? []), dayOf(sum, burnedOn.get(sum.day), now)]);
  }
  return [...weeks].map(([monday, days]) => {
    const whole = days.filter((day) => day.state === 'whole' && day.day < now);
    const orders = ordered.filter((order) => mondayOf(order.day) === monday);
    return {
      monday,
      days,
      wholeDays: whole.length,
      eaten: averageOf(whole.map((day) => day.kcal)),
      target: averageOf(whole.map((day) => day.target)),
      burned: averageOf(whole.map((day) => day.burned)),
      lunches: orders.length,
      spent: orders.reduce((all, order) => all + order.price, 0),
    };
  });
}

/** How many weeks the bars show. */
export const WEEKS = 12;

/** The days to ask for: the week shown and those before it. */
export const windowOf = (monday: string): { from: string; through: string } => ({ from: addDays(monday, -7 * (WEEKS - 1)), through: addDays(monday, 6) });
