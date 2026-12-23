/**
 * What the food service answers: a made-up order for every day, and weekly menus for Tálválogató (src/lunch/), the next
 * two weeks, with invented dishes, prices and allergens (lunch-dishes.ts). Teletál gives no details of the main course F2
 * the first time a session asks for it.
 */
import type { Day, Dish, WeekKey } from '../src/lunch/core/types.ts';
import { addDays, isoWeek, todayInBudapest } from '../src/lunch/core/weeks.ts';
import { addDays as daysAfter, daysBetween } from '../src/ui/days.ts';
import { inventedDishes } from './lunch-dishes.ts';

const weeks = (): WeekKey[] => [1, 2].map((ahead) => isoWeek(addDays(todayInBudapest(), ahead * 7)));
const menuOf = (week: WeekKey): Dish[] | null => (weeks().includes(week) ? inventedDishes(week) : null);
const upper = (value: string | null | undefined) => value?.toUpperCase() ?? null;

/** The tests answer for this address; without them the drawing shows. */
const PHOTO = 'https://www.teletal.hu/invented.webp';

/** The sessions that already asked for each dish that fails once. */
const asked = new Set<string>();

export function teletalSource() {
  const now = new Date().toISOString();
  return {
    id: '01a28000-0000-7000-8000-00000000000d', kind: 'TELETAL', name: 'teletal', enabled: true, connection: null, givesExports: false, youtubeStatus: null,
    fetchEverySeconds: 86400, keep: 200, itemLink: 'LINK', feedUrl: null, announcing: true, fetchAsked: false,
    createdAt: now, itemCount: 2, newestItemAt: now,
    status: { lastFetchAt: now, lastSuccessAt: now, failingSince: null, lastProblem: null },
  };
}

/** Every day a whole-day menu and two portions of something else, whose calories nobody knows on Mondays. */
function ordered(date: string) {
  const at = new Date(`${date}T00:00:00Z`);
  const day = (at.getUTCDay() || 7) as Day;
  const dishes = inventedDishes(isoWeek(at)).filter((d) => d.day === day && ['Z10', 'Z11'].includes(d.code)).map((dish, index) => {
    const known = day !== 1 || index === 0;
    const quantity = index + 1;
    return {
      code: dish.code, name: dish.name, menu: null, quantity, price: dish.price * quantity, kcal: known ? dish.kcal : null, nutrition: {},
      photo: known ? PHOTO : null, details: known ? 'KNOWN' : 'NONE', courses: [],
    };
  });
  const kcal = dishes.some((d) => d.kcal === null) ? null : dishes.reduce((sum, d) => sum + d.kcal! * d.quantity, 0);
  return { day: date, dishes, kcal, price: dishes.reduce((sum, d) => sum + d.price, 0) };
}

export const lunchQueries = {
  foodOrderedDays: (_: unknown, { from, through }: { from: string; through: string }) =>
    Array.from({ length: daysBetween(from, through) + 1 }, (_, index) => ordered(daysAfter(from, index))),
  foodTeletalWeeks: () => ({
    weeks: weeks().map((week) => {
      const dishes = inventedDishes(week);
      return { week, dishCount: dishes.length, days: [...new Set(dishes.map((d) => d.day))].sort() };
    }),
    status: { ...teletalSource().status, problem: null, asked: false },
  }),
  foodTeletalMenu: (_: unknown, { week }: { week: string }) =>
    menuOf(week)?.map(({ day, code, name, price, category, menuName, course }) => ({
      day, code, name, price, category, menuName, named: true, type: upper(course),
    })) ?? null,
  foodTeletalDetails: (_: unknown, { week, day, code }: { week: string; day: number; code: string }, { session }: { session: string }) => {
    const dish = menuOf(week)?.find((d) => d.day === day && d.code === code);
    if (dish === undefined) return null;
    const key = `${session}/${week}/${dish.id}`;
    if (code === 'F2' && !asked.has(key)) {
      asked.add(key);
      return { kcal: null, courses: [], problem: 'Teletál did not answer in time.' };
    }
    return {
      kcal: dish.kcal,
      courses: dish.components!.map(({ name, kcal, kind, allergens, ingredients }) => ({
        name, kcal, kind: upper(kind), allergens: allergens!.map(upper), ingredients,
        photo: PHOTO,
      })),
      problem: null,
    };
  },
};
