/**
 * What the food service answers: a made-up order for every day, and weekly menus for Tálválogató (src/lunch/) of
 * two weeks, with invented dishes, prices and allergens (lunch-dishes.ts). Teletál gives no details of the main course F2
 * the first time a session asks for it.
 */
import { addDays as daysAfter, daysBetween } from '@tkotosz/adventure-kit/words';
import type { Day, Dish, WeekKey } from '../src/lunch/core/types.ts';
import { addDays, isoWeek, todayInBudapest } from '../src/lunch/core/weeks.ts';
import { matches } from '../src/food/draft.ts';
import { inventedDishes } from './lunch-dishes.ts';

/**
 * Two weeks whose every day can still be ordered for. That takes two days, so on a Sunday they are not the next two: its Monday
 * is too soon.
 */
const weeks = (): WeekKey[] => [1, 2].map((ahead) => isoWeek(addDays(todayInBudapest(), ahead * 7 + 1)));
const menuOf = (week: WeekKey): Dish[] | null => (weeks().includes(week) ? inventedDishes(week) : null);
const upper = (value: string | null | undefined) => value?.toUpperCase() ?? null;

/** The tests answer for this address; without them the drawing shows. */
const PHOTO = 'https://www.teletal.hu/invented.webp';

/** The sessions that already asked for each dish that fails once. */
const asked = new Set<string>();

/** Every day a whole-day menu and two portions of something else, whose calories nobody knows on Mondays. */
export function ordered(date: string) {
  const at = new Date(`${date}T00:00:00Z`);
  const day = (at.getUTCDay() || 7) as Day;
  const dishes = inventedDishes(isoWeek(at)).filter((d) => d.day === day && ['Z10', 'Z11'].includes(d.code)).map((dish, index) => {
    const known = day !== 1 || index === 0;
    const quantity = index + 1;
    return {
      code: dish.code, name: dish.name, menu: null, quantity, price: dish.price * quantity, kcal: known ? dish.kcal : null, nutrition: {},
      photo: known ? PHOTO : null, details: known ? 'KNOWN' : 'NONE',
      courses: known ? dish.components!.map(({ name, kcal, allergens, ingredients }) => ({ name, kcal, photo: PHOTO, allergens: allergens?.map(upper) ?? null, ingredients, nutrition: { protein: 21.5, carbohydrate: 40, fat: 12, saturates: null, sugar: null, fiber: null, salt: null } })) : [],
    };
  });
  const kcal = dishes.some((d) => d.kcal === null) ? null : dishes.reduce((sum, d) => sum + d.kcal! * d.quantity, 0);
  return { day: date, dishes, kcal, price: dishes.reduce((sum, d) => sum + d.price, 0) };
}

export const lunchQueries = {
  foodOrderedDays: (_: unknown, { from, through }: { from: string; through: string }) =>
    Array.from({ length: daysBetween(from, through) + 1 }, (_, index) => ordered(daysAfter(from, index))),
  /** Of the last hundred days and the next two weeks. */
  foodLunches: (_: unknown, { words, first, skip }: { words: string; first: number; skip: number }) => {
    const today = todayInBudapest().toISOString().slice(0, 10);
    const all = Array.from({ length: 114 }, (_day, ago) => ordered(daysAfter(today, 14 - ago))).flatMap(({ day, dishes }) => dishes.map((dish) => ({ day, dish })));
    const found = all.filter(({ dish }) => matches([dish.name, ...dish.courses.map(({ name }) => name)], words));
    return { total: found.length, lunches: found.slice(skip, skip + first) };
  },
  foodTeletalWeeks: () => ({
    weeks: weeks().map((week) => {
      const dishes = inventedDishes(week);
      return { week, dishCount: dishes.length, days: [...new Set(dishes.map((d) => d.day))].sort() };
    }),
    status: { lastFetchAt: new Date().toISOString(), lastSuccessAt: new Date().toISOString(), failingSince: null, problem: null, asked: false },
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
