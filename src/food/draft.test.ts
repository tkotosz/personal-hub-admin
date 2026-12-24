import { describe, expect, it } from 'vitest';
import type { Food, FoodTable, Meal, MealLine } from './api.ts';
import { dishLine, draftKcal, draftOf, foodLine, inputsOf, lineKcal, matches, onceLine, usualMealLine, valuesText, withUsualMeal } from './draft.ts';

const values = (kcal: number) => ({ kcal, protein: null, carbohydrate: null, fat: null });
const oats: Food = { id: 'oats', name: 'Oats', otherNames: ['zabpehely'], unit: 'GRAM', values: { kcal: 370, protein: 13, carbohydrate: 60, fat: null }, source: 'the label' };
const egg: Food = { id: 'egg', name: 'Egg', otherNames: [], unit: 'PIECE', values: values(80), source: 'a food table' };
const usual = { id: 'usual', name: 'Usual breakfast', kcal: 462, foods: [{ food: oats, amount: 60 }, { food: egg, amount: 3 }] };
const table: FoodTable = { foods: [oats, egg], usualMeals: [usual] };
const line = (more: Partial<MealLine>): MealLine => ({ name: 'Oats', amount: 60, unit: 'GRAM', values: values(222), foodId: 'oats', usualMealId: null, dishCode: null, dishDay: null, ...more });
const meal = (...lines: MealLine[]): Meal => ({ kind: 'BREAKFAST', ordered: false, lines, kcal: null });

describe('a meal being entered', () => {
  it('counts grams by a hundred and pieces one by one', () => {
    expect(lineKcal(foodLine(oats, 60))).toBeCloseTo(222);
    expect(lineKcal(foodLine(egg, 3))).toBe(240);
    expect(draftKcal([foodLine(oats, 60), foodLine(egg, 3), onceLine('Pancake', values(310))])).toBeCloseTo(772);
  });

  it('takes one piece without asking, but not a number of grams', () => {
    expect(foodLine(egg).amount).toBe('1');
    expect(foodLine(oats).amount).toBe('');
    expect(inputsOf([foodLine(oats)])).toBeNull();
    expect(draftKcal([foodLine(oats)])).toBeNull();
  });

  it('is sent with amounts typed with a comma or a point', () => {
    const [half, dish] = [{ ...foodLine(egg), amount: '1,5' }, { ...dishLine({ code: 'F1', name: 'Goulash', quantity: 1, kcal: null, photo: null }, '2027-01-04'), amount: '0.5' }];
    expect(inputsOf([half, dish, onceLine('Pancake', values(310))])).toEqual([
      { foodId: 'egg', amount: 1.5 },
      { dishCode: 'F1', dishDay: '2027-01-04', amount: 0.5 },
      { name: 'Pancake', values: { kcal: 310 } },
    ]);
    expect(draftKcal([dish])).toBeNull();
    for (const typed of ['0', '-1', 'two', '1.2.3']) expect(inputsOf([{ ...foodLine(egg), amount: typed }]), typed).toBeNull();
  });

  it('takes a usual meal as one line, and one more of it as its amount', () => {
    const once = withUsualMeal([foodLine(egg)], usual);
    expect(inputsOf(once)).toEqual([{ foodId: 'egg', amount: 1 }, { usualMealId: 'usual', amount: 1 }]);
    const twice = withUsualMeal(once, usual);
    expect(inputsOf(twice)).toEqual([{ foodId: 'egg', amount: 1 }, { usualMealId: 'usual', amount: 2 }]);
    expect(draftKcal(twice)).toBe(1004);
    expect(inputsOf(withUsualMeal([{ ...usualMealLine(usual), amount: '' }], usual))).toEqual([{ usualMealId: 'usual', amount: 1 }]);
  });
});

describe('a meal being changed', () => {
  it('keeps the foods and dishes it was entered with', () => {
    const dish = line({ name: 'Goulash', amount: 0.5, unit: 'PORTION', values: values(300), foodId: null, dishCode: 'F1', dishDay: '2027-01-03' });
    const draft = draftOf(meal(line({}), dish), table);
    expect(inputsOf(draft)).toEqual([{ foodId: 'oats', amount: 60 }, { dishCode: 'F1', dishDay: '2027-01-03', amount: 0.5 }]);
    expect(draftKcal(draft)).toBeCloseTo(522);
  });

  it('keeps a usual meal, or its calories when it was changed or removed since', () => {
    const coffee = (kcal: number, usualMealId: string) => line({ name: 'Usual breakfast', amount: 2, unit: 'PORTION', values: values(kcal), foodId: null, usualMealId });
    expect(inputsOf(draftOf(meal(coffee(924, 'usual'), coffee(800, 'usual'), coffee(924, 'gone')), table))).toEqual([
      { usualMealId: 'usual', amount: 2 },
      { name: '2 × Usual breakfast', values: { kcal: 800 } },
      { name: '2 × Usual breakfast', values: { kcal: 924 } },
    ]);
  });

  it('keeps the calories of a food that was corrected or removed since', () => {
    const [corrected, gone] = [line({ values: values(200) }), line({ name: 'Old bread', foodId: 'bread', values: values(150) })];
    expect(inputsOf(draftOf(meal(corrected, gone), table))).toEqual([
      { name: 'Oats', values: { kcal: 200 } },
      { name: 'Old bread', values: { kcal: 150 } },
    ]);
  });

  it('does not know the calories of a dish Teletál gives none for', () => {
    const dish = line({ amount: 1, unit: 'PORTION', values: null, foodId: null, dishCode: 'Z10', dishDay: '2027-01-04' });
    expect(draftKcal(draftOf(meal(dish), table))).toBeNull();
  });
});

it('finds a food by words of any of its names, accents aside', () => {
  const names = ['Túró rudi', 'curd bar'];
  for (const typed of ['', 'turo', 'RUDI tú', 'bar']) expect(matches(names, typed), typed).toBe(true);
  for (const typed of ['turo bar', 'milk']) expect(matches(names, typed), typed).toBe(false);
});

it('writes the values that are known', () => {
  expect(valuesText(oats.values)).toBe('13 g protein, 60 g carbs');
  expect(valuesText(egg.values)).toBe('');
});
