import { graphql } from '../api.ts';
import type { Allergen, CourseKind, CustomCourse, Day, Dish, DishDetails, PublishedWeek, WeekKey } from './core/types.ts';

/** The source the menus come from, as sync has it: on or off, and how its fetches go. */
export type MenuSource = {
  enabled: boolean;
  status: { lastSuccessAt: string | null; failingSince: string | null };
};

export type WeeksAnswer = { syncTeletalWeeks: { weeks: { week: WeekKey; days: Day[] }[]; source: MenuSource } };

export const weeksFields = 'syncTeletalWeeks { weeks { week days } source { enabled status { lastSuccessAt failingSince } } }';

export const publishedWeeks = ({ syncTeletalWeeks: { weeks } }: Pick<WeeksAnswer, 'syncTeletalWeeks'>): PublishedWeek[] =>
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
  const { syncTeletalMenu } = await graphql<{ syncTeletalMenu: MenuLine[] | null }>(
    token,
    'query LunchMenu($week: String!) { syncTeletalMenu(week: $week) { day code name named price category menuName type } }',
    { week },
  );
  return (syncTeletalMenu ?? []).map(({ type, named, ...line }) => ({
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
  const { syncTeletalDetails: details } = await graphql<{ syncTeletalDetails: DetailsAnswer | null }>(
    token,
    'query LunchDetails($week: String!, $day: Int!, $code: String!) { syncTeletalDetails(week: $week, day: $day, code: $code) { kcal courses { name kcal kind photo allergens ingredients } problem } }',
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
