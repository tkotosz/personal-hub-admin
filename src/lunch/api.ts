import { graphql } from '../api.ts';
import type { Allergen, CourseKind, CustomCourse, Day, Dish, DishDetails, PublishedWeek, WeekKey } from './core/types.ts';

/** How the hub's reading of the menus goes. */
export type MenuStatus = { lastSuccessAt: string | null; failingSince: string | null };

export type WeeksAnswer = { foodTeletalWeeks: { weeks: { week: WeekKey; days: Day[] }[]; status: MenuStatus } };

export const weeksFields = 'foodTeletalWeeks { weeks { week days } status { lastSuccessAt failingSince } }';

export const publishedWeeks = ({ foodTeletalWeeks: { weeks } }: Pick<WeeksAnswer, 'foodTeletalWeeks'>): PublishedWeek[] =>
  weeks.map(({ week, days }) => ({ key: week, days }));

type MenuLine = {
  day: Day;
  code: string;
  name: string;
  named: boolean;
  price: number;
  category: string;
  menuName: string;
  type: Uppercase<CustomCourse> | null;
};

/** What can be ordered in a week, without the dishes' details; empty when the hub no longer has the week. */
export async function loadMenu(token: string, week: WeekKey): Promise<Dish[]> {
  const { foodTeletalMenu } = await graphql<{ foodTeletalMenu: MenuLine[] | null }>(
    token,
    'query LunchMenu($week: String!) { foodTeletalMenu(week: $week) { day code name named price category menuName type } }',
    { week },
  );
  return (foodTeletalMenu ?? []).map(({ type, named, ...line }) => ({
    ...line,
    id: `${line.day}:${line.code}`,
    ...(named ? {} : { unnamed: true as const }),
    course: type && (type.toLowerCase() as CustomCourse),
    kcal: null,
  }));
}

type DetailsAnswer = {
  kcal: number | null;
  courses: {
    name: string;
    kcal: number;
    kind: Uppercase<CourseKind> | null;
    photo: string | null;
    allergens: Uppercase<Allergen>[] | null;
    ingredients: string | null;
  }[];
  problem: string | null;
};

/** What Teletál's page says of a dish; the hub asks it when it does not have it yet, which takes some seconds. */
export async function loadDetails(token: string, week: WeekKey, id: string): Promise<DishDetails> {
  const [day, code] = id.split(':');
  const { foodTeletalDetails: details } = await graphql<{ foodTeletalDetails: DetailsAnswer | null }>(
    token,
    'query LunchDetails($week: String!, $day: Int!, $code: String!) { foodTeletalDetails(week: $week, day: $day, code: $code) { kcal courses { name kcal kind photo allergens ingredients } problem } }',
    { week, day: Number(day), code },
  );
  if (details === null || details.problem !== null) throw new Error(details?.problem ?? 'Not on the menu.');
  const components = details.courses.map(({ kind, allergens, ...course }) => ({
    ...course,
    ...(kind && { kind: kind.toLowerCase() as CourseKind }),
    allergens: allergens && allergens.map((allergen) => allergen.toLowerCase() as Allergen),
  }));
  return { id, kcal: details.kcal, components, photo: components.find(({ photo }) => photo)?.photo ?? null };
}
