import type { Food, FoodTable, FoodUnit, FoodValues, LineInput, Meal, UsualMeal, WaitingDish } from './api.ts';
import { plain, timesText, typedNumber } from './words.ts';

/**
 * A meal while it is being entered. Everything here is pure. A line is a food or a usual meal of the table, a
 * dish that was ordered, or something with values of its own; its amount is kept as it is typed.
 */
export type DraftLine = {
  key: string;
  name: string;
  /** Null for something with values of its own. */
  unit: FoodUnit | null;
  amount: string;
  /** Of one gram, piece or portion; of all of it without a unit. Null when nobody knows it (yet). */
  kcal: number | null;
  foodId?: string;
  usualMealId?: string;
  dishCode?: string;
  dishDay?: string;
  values?: FoodValues;
};

let keys = 0;
const key = (): string => `line-${++keys}`;
const perOne = (food: Food): number => (food.unit === 'GRAM' ? food.values.kcal / 100 : food.values.kcal);

export const foodLine = (food: Food, amount?: number): DraftLine => ({
  key: key(),
  name: food.name,
  unit: food.unit,
  // a piece goes without saying, a number of grams does not
  amount: amount === undefined ? (food.unit === 'GRAM' ? '' : '1') : String(amount),
  kcal: perOne(food),
  foodId: food.id,
});

export const usualMealLine = (meal: UsualMeal, amount = 1): DraftLine => ({ key: key(), name: meal.name, unit: 'PORTION', amount: String(amount), kcal: meal.kcal, usualMealId: meal.id });

/** How much of a waiting dish is eaten at once: a portion, or what is left of one. */
export const ateOf = (dish: WaitingDish): number => Math.min(1, dish.portions);

export const dishLine = (dish: WaitingDish): DraftLine => ({ key: key(), name: dish.name, unit: 'PORTION', amount: String(ateOf(dish)), kcal: dish.kcal, dishCode: dish.code, dishDay: dish.day });

/** What an "Ate it" sends. */
export const ateInput = (dish: WaitingDish): LineInput => ({ dishCode: dish.code, dishDay: dish.day, amount: ateOf(dish) });

export const onceLine = (name: string, values: FoodValues): DraftLine => ({ key: key(), name, unit: null, amount: '', kcal: values.kcal, values });

/** One more of a usual meal: a second coffee is a matter of the first one's amount. */
export function withUsualMeal(lines: DraftLine[], meal: UsualMeal): DraftLine[] {
  const there = lines.find((line) => line.usualMealId === meal.id);
  if (there === undefined) return [...lines, usualMealLine(meal)];
  return lines.map((line) => (line === there ? { ...line, amount: String((typedNumber(line.amount) ?? 0) + 1) } : line));
}

/**
 * A meal that is there, to be changed. A meal keeps the calories it was entered with: a line whose food is gone
 * or was corrected since stays as it is, with values of its own.
 */
export function draftOf(meal: Meal, table: FoodTable): DraftLine[] {
  return meal.lines.map((line) => {
    if (line.dishCode !== null && line.dishDay !== null && line.amount !== null) {
      return { key: key(), name: line.name, unit: 'PORTION', amount: String(line.amount), kcal: line.values === null ? null : line.values.kcal / line.amount, dishCode: line.dishCode, dishDay: line.dishDay };
    }
    const usual = table.usualMeals.find(({ id }) => id === line.usualMealId);
    if (usual !== undefined && line.amount !== null && line.values !== null && Math.abs(usual.kcal * line.amount - line.values.kcal) < 0.5) return usualMealLine(usual, line.amount);
    const food = table.foods.find(({ id }) => id === line.foodId);
    const same = food !== undefined && food.unit === line.unit && line.amount !== null && line.values !== null && Math.abs(perOne(food) * line.amount - line.values.kcal) < 0.5;
    if (food !== undefined && line.amount !== null && same) return foodLine(food, line.amount);
    return onceLine(line.usualMealId === null ? line.name : timesText(line.amount, line.name), line.values ?? { kcal: 0, protein: null, carbohydrate: null, fat: null });
  });
}

/** The calories of a line; null when they are not known, or its amount is not a number yet. */
export function lineKcal(line: DraftLine): number | null {
  if (line.unit === null) return line.kcal;
  const amount = typedNumber(line.amount);
  return amount === null || line.kcal === null ? null : line.kcal * amount;
}

/** All of it; null when the calories of a line are not known. */
export function draftKcal(lines: DraftLine[]): number | null {
  const all = lines.map(lineKcal);
  return all.some((kcal) => kcal === null) ? null : all.reduce<number>((sum, kcal) => sum + (kcal ?? 0), 0);
}

const known = (values: FoodValues) => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)) as LineInput['values'];

/** The lines as they are sent; null while an amount is not a number. */
export function inputsOf(lines: DraftLine[]): LineInput[] | null {
  const inputs: LineInput[] = [];
  for (const { name, unit, amount: typed, foodId, usualMealId, dishCode, dishDay, values } of lines) {
    if (unit === null) {
      inputs.push({ name, values: known(values ?? { kcal: 0, protein: null, carbohydrate: null, fat: null }) });
      continue;
    }
    const amount = typedNumber(typed);
    if (amount === null) return null;
    inputs.push(foodId !== undefined ? { foodId, amount } : usualMealId !== undefined ? { usualMealId, amount } : { dishCode, dishDay, amount });
  }
  return inputs;
}

/** Small letters without accents: `Zöldség` is found by `zoldseg`. */
const simple = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Whether every word typed is in one of the names. */
export function matches(names: string[], typed: string): boolean {
  const words = simple(typed).split(/\s+/).filter((word) => word !== '');
  return names.some((name) => words.every((word) => simple(name).includes(word)));
}

/** `370 kcal, 13 g protein`: a food's values in a line; what is not known is left out. */
export function valuesText(values: FoodValues): string {
  const grams = (['protein', 'carbohydrate', 'fat'] as const).flatMap((name) => (values[name] === null ? [] : [`${plain(values[name])} g ${name === 'carbohydrate' ? 'carbs' : name}`]));
  return grams.join(', ');
}
