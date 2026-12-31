import { graphql, SessionExpired, type UserError } from '../api.ts';

export type MealKind = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
export type FoodUnit = 'GRAM' | 'PIECE' | 'PORTION';
/** Grams are null when they are not known, never zero. */
export type FoodValues = { kcal: number; protein: number | null; carbohydrate: number | null; fat: number | null };

/** Something eaten, with the values it was entered with. */
export type MealLine = { name: string; amount: number | null; unit: FoodUnit | null; values: FoodValues | null; foodId: string | null; usualMealId: string | null; dishCode: string | null; dishDay: string | null };
export type Meal = { kind: MealKind; lines: MealLine[]; kcal: number | null };
/** An ordered dish nobody ate yet: the day it came for, how many portions are left, and the values of one. */
export type WaitingDish = { day: string; code: string; name: string; portions: number; kcal: number | null; photo: string | null };
/** What was eaten on a day; `waiting` are the dishes of the day and the two before it that nobody ate yet; `missing` are the meals nobody told of yet; `goal` the calories the owner wants to eat more (below zero: fewer) than they burn. */
export type FoodDay = { day: string; meals: Meal[]; missing: MealKind[]; waiting: WaitingDish[]; values: FoodValues; complete: boolean; goal: number };

/** A day without what its meals were. */
export type DaySum = Omit<FoodDay, 'meals' | 'waiting'> & { meals: Pick<Meal, 'kind'>[] };

/** The calories burned on a day, from the watch: today's are as far as it was last read. `usual` is a day's average in the four weeks before the day's week. Null is not known. */
export type Burned = { day: string; total: number | null; usual: number | null };

/** A food of the owner's own table; its values are for 100 grams, a piece or a portion. */
export type Food = { id: string; name: string; otherNames: string[]; unit: FoodUnit; values: FoodValues; source: string };
export type UsualMeal = { id: string; name: string; kcal: number; foods: { amount: number; food: Food }[] };
export type FoodTable = { foods: Food[]; usualMeals: UsualMeal[] };

/** A dish ordered from Teletál for the day, its values of one portion. */
export type DayDish = { code: string; name: string; quantity: number; kcal: number | null; photo: string | null };

/** One thing eaten as it is sent: a food, a usual meal, a dish, or a name with its values. */
export type LineInput = { foodId?: string; usualMealId?: string; dishCode?: string; dishDay?: string; amount?: number; name?: string; values?: Partial<FoodValues> & { kcal: number } };

const VALUES = 'values { kcal protein carbohydrate fat }';
const DAY = `day missing complete goal ${VALUES} waiting { day code name portions kcal photo } meals { kind kcal lines { name amount unit foodId usualMealId dishCode dishDay ${VALUES} } }`;
const FOOD = `id name otherNames unit source ${VALUES}`;
const USUAL_MEAL = `id name kcal foods { amount food { ${FOOD} } }`;
const ERRORS = 'userErrors { path code message }';

/** A day: what was eaten, and what was ordered for it. */
export async function getDay(token: string, day: string): Promise<{ eaten: FoodDay; ordered: DayDish[] }> {
  const data = await graphql<{ foodDays: FoodDay[]; foodOrderedDays: { dishes: DayDish[] }[] }>(
    token,
    `query FoodDay($day: String!) { foodDays(from: $day, through: $day) { ${DAY} } foodOrderedDays(from: $day, through: $day) { dishes { code name quantity kcal photo } } }`,
    { day },
  );
  return { eaten: data.foodDays[0], ordered: data.foodOrderedDays[0]?.dishes ?? [] };
}

export const BURNED = 'day total usual';

/** From health, asked on its own: without it the meals are shown all the same. */
export async function getBurned(token: string, from: string, through: string): Promise<Burned[]> {
  try {
    return (await graphql<{ burnedDays: Burned[] }>(token, `query BurnedDays($from: String!, $through: String!) { burnedDays(from: $from, through: $through) { ${BURNED} } }`, { from, through })).burnedDays;
  } catch (error) {
    if (error instanceof SessionExpired) throw error;
    return [];
  }
}

/** Many days: what each came to, and what the lunches ordered for them cost, in forints. */
export async function getDays(token: string, from: string, through: string): Promise<{ eaten: DaySum[]; ordered: { day: string; price: number }[] }> {
  const data = await graphql<{ foodDays: DaySum[]; foodOrderedDays: { day: string; price: number }[] }>(
    token,
    `query FoodWeeks($from: String!, $through: String!) { foodDays(from: $from, through: $through) { day missing complete goal ${VALUES} meals { kind } } foodOrderedDays(from: $from, through: $through) { day price } }`,
    { from, through },
  );
  return { eaten: data.foodDays, ordered: data.foodOrderedDays };
}

/** Every food and usual meal: the owner's table is small, so it is searched here. */
export async function getTable(token: string): Promise<FoodTable> {
  return (await graphql<{ foodTable: FoodTable }>(token, `query FoodTable { foodTable { foods { ${FOOD} } usualMeals { ${USUAL_MEAL} } } }`)).foodTable;
}

type DayAnswer = { day: FoodDay | null; userErrors: UserError[] };

/** The lines take the place of what was told of the meal; with `add` they are added to it. */
export async function saveMeal(token: string, day: string, kind: MealKind, lines: LineInput[], add = false): Promise<DayAnswer> {
  const query = `mutation SaveFoodMeal($input: SaveFoodMealInput!) { saveFoodMeal(input: $input) { day { ${DAY} } ${ERRORS} } }`;
  return (await graphql<{ saveFoodMeal: DayAnswer }>(token, query, { input: { day, kind, lines, add } })).saveFoodMeal;
}

export async function removeMeal(token: string, day: string, kind: MealKind): Promise<DayAnswer> {
  const query = `mutation RemoveFoodMeal($day: String!, $kind: FoodMealKind!) { removeFoodMeal(day: $day, kind: $kind) { day { ${DAY} } ${ERRORS} } }`;
  return (await graphql<{ removeFoodMeal: DayAnswer }>(token, query, { day, kind })).removeFoodMeal;
}

export async function saveGoal(token: string, calories: number): Promise<DayAnswer> {
  const query = `mutation SaveFoodGoal($calories: Int!) { saveFoodGoal(calories: $calories) { day { ${DAY} } ${ERRORS} } }`;
  return (await graphql<{ saveFoodGoal: DayAnswer }>(token, query, { calories })).saveFoodGoal;
}

export type FoodInput = { id?: string; name: string; otherNames: string[]; unit: FoodUnit; values: Partial<FoodValues> & { kcal: number }; source: string };

export async function saveFood(token: string, input: FoodInput): Promise<{ food: Food | null; userErrors: UserError[] }> {
  const query = `mutation SaveFood($input: SaveFoodInput!) { saveFood(input: $input) { food { ${FOOD} } ${ERRORS} } }`;
  return (await graphql<{ saveFood: { food: Food | null; userErrors: UserError[] } }>(token, query, { input })).saveFood;
}

export async function removeFood(token: string, id: string): Promise<{ userErrors: UserError[] }> {
  return (await graphql<{ removeFood: { userErrors: UserError[] } }>(token, `mutation RemoveFood($id: ID!) { removeFood(id: $id) { removedId ${ERRORS} } }`, { id })).removeFood;
}

export type UsualMealInput = { id?: string; name: string; foods: { foodId: string; amount: number }[] };

export async function saveUsualMeal(token: string, input: UsualMealInput): Promise<{ usualMeal: UsualMeal | null; userErrors: UserError[] }> {
  const query = `mutation SaveFoodUsualMeal($input: SaveFoodUsualMealInput!) { saveFoodUsualMeal(input: $input) { usualMeal { ${USUAL_MEAL} } ${ERRORS} } }`;
  return (await graphql<{ saveFoodUsualMeal: { usualMeal: UsualMeal | null; userErrors: UserError[] } }>(token, query, { input })).saveFoodUsualMeal;
}

export async function removeUsualMeal(token: string, id: string): Promise<{ userErrors: UserError[] }> {
  const query = `mutation RemoveFoodUsualMeal($id: ID!) { removeFoodUsualMeal(id: $id) { removedId ${ERRORS} } }`;
  return (await graphql<{ removeFoodUsualMeal: { userErrors: UserError[] } }>(token, query, { id })).removeFoodUsualMeal;
}
