import { shortDay, today } from '@tkotosz/adventure-kit/words';
import { graphql } from '../api.ts';
import { forintsText, plain } from './words.ts';

/** Every dish ordered from Teletál, and one of them with everything known of it. */
export type Lunch = { day: string; dish: LunchDish };
/** `menu` is the menu ordered for the whole week that the dish comes with; the calories are of one portion. */
export type LunchDish = { code: string; name: string; menu: string | null; quantity: number; price: number; kcal: number | null; photo: string | null; courses: { name: string }[] };

type Nutrition = Record<'fat' | 'saturates' | 'carbohydrate' | 'sugar' | 'fiber' | 'protein' | 'salt', number | null>;
export type Course = { name: string; kcal: number; photo: string | null; allergens: string[] | null; ingredients: string | null; nutrition: Nutrition };
/** `details`: known, waiting to be looked up, or Teletál has no page for the dish. */
export type LunchDetails = Omit<LunchDish, 'courses'> & { details: 'KNOWN' | 'PENDING' | 'NONE'; courses: Course[] };

const DISH = 'code name menu quantity price kcal photo';

/** How many lunches are read at a time. */
export const PAGE = 30;

/** The lunches some words find (all of them without), the newest day first, after so many. */
export async function getLunches(token: string, words: string, skip: number): Promise<{ total: number; lunches: Lunch[] }> {
  const query = `query FoodLunches($words: String!, $first: Int!, $skip: Int!) { foodLunches(words: $words, first: $first, skip: $skip) { total lunches { day dish { ${DISH} courses { name } } } } }`;
  return (await graphql<{ foodLunches: { total: number; lunches: Lunch[] } }>(token, query, { words, first: PAGE, skip })).foodLunches;
}

/** One dish of a day; null when none with this code was ordered for it. */
export async function getLunch(token: string, { day, code }: LunchKey): Promise<LunchDetails | null> {
  const query = `query FoodLunch($day: String!) { foodOrderedDays(from: $day, through: $day) { dishes { ${DISH} details courses { name kcal photo allergens ingredients nutrition { fat saturates carbohydrate sugar fiber protein salt } } } } }`;
  const { foodOrderedDays } = await graphql<{ foodOrderedDays: { dishes: LunchDetails[] }[] }>(token, query, { day });
  return foodOrderedDays[0]?.dishes.find((dish) => dish.code === code) ?? null;
}

export type LunchKey = { day: string; code: string };

/** The address a lunch opens at, such as `/food/lunches?lunch=2027-01-04/P`. */
export const lunchPath = ({ day, code }: LunchKey): string => `/food/lunches?lunch=${day}/${encodeURIComponent(code)}`;

/** The lunch of an address; null when it names none. */
export function lunchOf(text: string | null): LunchKey | null {
  const [, day, code] = /^(\d{4}-\d{2}-\d{2})\/(.+)$/.exec(text ?? '') ?? [];
  return day === undefined || code === undefined || Number.isNaN(Date.parse(day)) ? null : { day, code };
}

/** `Thu 24 Dec`, with its year when that is not this one. */
export const lunchDay = (day: string, now: string = today()): string => (day.slice(0, 4) === now.slice(0, 4) ? shortDay(day) : `${shortDay(day)} ${day.slice(0, 4)}`);

/** `Thu 24 Dec · I · 2,075 Ft` */
export const besideLunch = ({ day, dish }: Lunch, now?: string): string =>
  [lunchDay(day, now), dish.quantity === 1 ? dish.code : `${dish.code}, ${dish.quantity} portions`, forintsText(dish.price)].join(' · ');

/** A menu for the whole day is called the same every time: its courses say what it was. Null for a dish its name tells enough of. */
export const coursesText = ({ name, menu, courses }: Pick<LunchDish, 'name' | 'menu' | 'courses'>): string | null =>
  menu === null && courses.length > 2 && !name.includes(courses[0].name) ? courses.map((course) => course.name).join(', ') : null;

const GRAMS: [keyof Nutrition, string][] = [['protein', 'protein'], ['carbohydrate', 'carbohydrate'], ['sugar', 'of it sugar'], ['fat', 'fat'], ['saturates', 'of it saturated'], ['fiber', 'fiber'], ['salt', 'salt']];

/** `30 g protein, 80 g carbohydrate, 12 g of it sugar`: what is not known is left out. */
export const nutritionText = (nutrition: Nutrition): string =>
  GRAMS.flatMap(([key, name]) => {
    const grams = nutrition[key];
    return grams === null ? [] : [`${plain(grams)} g ${name}`];
  }).join(', ');

/** `gluten, milk`; that there are none, or that nobody knows. */
export const allergensText = (allergens: string[] | null): string => (allergens === null ? 'not known' : allergens.length === 0 ? 'none' : allergens.map((name) => name.toLowerCase()).join(', '));
