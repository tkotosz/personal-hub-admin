import { addDays, today } from '@tkotosz/adventure-kit/words';

/**
 * The meals and the table of foods, one of each per mock session. All of it is invented. Yesterday has every meal,
 * and a portion of its lunch is left; today has nothing yet but an ordered lunch, and days before that nothing but lunches.
 */

type Values = { kcal: number; protein: number | null; carbohydrate: number | null; fat: number | null };
type Unit = 'GRAM' | 'PIECE' | 'PORTION';
type Food = { id: string; name: string; otherNames: string[]; unit: Unit; values: Values; source: string };
type Line = { name: string; amount: number | null; unit: Unit | null; values: Values | null; foodId: string | null; usualMealId: string | null; dishCode: string | null; dishDay: string | null };
type LineInput = Partial<Omit<Line, 'values'>> & { values?: Partial<Values> & { kcal: number } };
type UsualMeal = { id: string; name: string; foods: { foodId: string; amount: number }[] };
type Kind = 'BREAKFAST' | 'LUNCH' | 'DINNER' | 'SNACK';
type Kitchen = { foods: Food[]; usualMeals: UsualMeal[]; meals: Map<string, Line[]>; goal: number };
type Dish = { code: string; name: string; quantity: number; kcal: number | null; photo: string | null };
/** The dishes ordered for a day (mock/lunch.ts). */
type Ordered = (day: string) => { dishes: Dish[] };
type Context = { session: string };

const KINDS: Kind[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
const values = (kcal: number, protein: number | null = null, carbohydrate: number | null = null, fat: number | null = null): Values => ({ kcal, protein, carbohydrate, fat });
const error = (code: string, message: string) => [{ path: ['input'], code, message }];
const sessions = new Map<string, Kitchen>();

function kitchenOf(session: string, ordered: Ordered): Kitchen {
  const known = sessions.get(session);
  if (known !== undefined) return known;
  const foods: Food[] = [
    { id: 'oats', name: 'Oats', otherNames: ['zabpehely'], unit: 'GRAM', values: values(370, 13, 60, 7), source: 'the label' },
    { id: 'milk', name: 'Milk', otherNames: ['tej'], unit: 'GRAM', values: values(46, 3.4, 4.8, 1.5), source: 'the label' },
    { id: 'egg', name: 'Egg', otherNames: ['tojás'], unit: 'PIECE', values: values(80, 7, 0.5, 5.5), source: 'a food table' },
    { id: 'bread', name: 'Rye bread', otherNames: ['rozskenyér'], unit: 'GRAM', values: values(230, 7), source: "the owner's estimate" },
  ];
  const kitchen: Kitchen = {
    foods,
    usualMeals: [{ id: 'usual', name: 'Usual breakfast', foods: [{ foodId: 'oats', amount: 60 }, { foodId: 'milk', amount: 200 }] }],
    meals: new Map(),
    goal: 0,
  };
  const yesterday = addDays(today(), -1);
  kitchen.meals.set(`${yesterday}/BREAKFAST`, [lineOf(foods[0], 60), lineOf(foods[1], 200)]);
  kitchen.meals.set(`${yesterday}/DINNER`, [lineOf(foods[2], 3), lineOf(foods[3], 100)]);
  // whole weeks of lunches for the weeks page
  for (let day = yesterday; day >= addDays(yesterday, -100); day = addDays(day, -1)) {
    kitchen.meals.set(`${day}/LUNCH`, ordered(day).dishes.map((dish) => dishLine(dish, day, day === yesterday ? 1 : dish.quantity)));
  }
  sessions.set(session, kitchen);
  return kitchen;
}

const times = (one: Values, factor: number): Values => {
  const scaled = (value: number | null) => (value === null ? null : value * factor);
  return { kcal: one.kcal * factor, protein: scaled(one.protein), carbohydrate: scaled(one.carbohydrate), fat: scaled(one.fat) };
};
const lineOf = (food: Food, amount: number): Line => ({ name: food.name, amount, unit: food.unit, values: times(food.values, food.unit === 'GRAM' ? amount / 100 : amount), foodId: food.id, usualMealId: null, dishCode: null, dishDay: null });
const dishLine = (dish: Dish, day: string, amount: number): Line => ({ name: dish.name, amount, unit: 'PORTION', values: dish.kcal === null ? null : times(values(dish.kcal, 30, 80, 25), amount), foodId: null, usualMealId: null, dishCode: dish.code, dishDay: day });

export function foodMock(ordered: Ordered) {
  const waitingOn = (kitchen: Kitchen, day: string) => {
    const eaten = [...kitchen.meals.values()].flat();
    return [-2, -1, 0].map((ago) => addDays(day, ago)).flatMap((from) =>
      ordered(from).dishes.flatMap(({ code, name, quantity, kcal, photo }) => {
        const portions = quantity - eaten.filter((line) => line.dishCode === code && line.dishDay === from).reduce((sum, line) => sum + line.amount!, 0);
        return portions > 0 ? [{ day: from, code, name, portions, kcal, photo }] : [];
      }),
    );
  };
  const dayOf = (kitchen: Kitchen, day: string) => {
    const meals = KINDS.flatMap((kind) => {
      const lines = kitchen.meals.get(`${day}/${kind}`);
      if (lines === undefined) return [];
      const kcal = lines.some((line) => line.values === null) ? null : lines.reduce((sum, line) => sum + line.values!.kcal, 0);
      return [{ kind, lines, kcal }];
    });
    const lines = meals.flatMap((meal) => meal.lines);
    const known = lines.flatMap((line) => (line.values === null ? [] : [line.values]));
    const sum = (name: keyof Values) => (known.some((one) => one[name] === null) ? null : known.reduce((all, one) => all + (one[name] ?? 0), 0));
    return {
      day,
      meals,
      missing: day > today() ? [] : KINDS.filter((kind) => kind !== 'SNACK' && !meals.some((meal) => meal.kind === kind)),
      waiting: day > today() ? [] : waitingOn(kitchen, day),
      values: { kcal: sum('kcal') ?? 0, protein: sum('protein'), carbohydrate: sum('carbohydrate'), fat: sum('fat') },
      complete: known.length === lines.length,
      goal: kitchen.goal,
    };
  };
  const usualMealOf = (kitchen: Kitchen, meal: UsualMeal) => {
    const foods = meal.foods.map(({ foodId, amount }) => ({ amount, food: kitchen.foods.find((food) => food.id === foodId)! }));
    return { id: meal.id, name: meal.name, foods, kcal: foods.reduce((sum, { food, amount }) => sum + lineOf(food, amount).values!.kcal, 0) };
  };
  const understood = (kitchen: Kitchen, day: string, input: LineInput): Line | null => {
    if (input.foodId) {
      const food = kitchen.foods.find(({ id }) => id === input.foodId);
      return food === undefined ? null : lineOf(food, input.amount ?? 1);
    }
    if (input.usualMealId) {
      const usual = kitchen.usualMeals.find(({ id }) => id === input.usualMealId);
      if (usual === undefined) return null;
      const amount = input.amount ?? 1;
      return { name: usual.name, amount, unit: 'PORTION', values: values(usualMealOf(kitchen, usual).kcal * amount), foodId: null, usualMealId: usual.id, dishCode: null, dishDay: null };
    }
    if (input.dishCode) {
      const from = input.dishDay ?? day;
      const dish = ordered(from).dishes.find(({ code }) => code === input.dishCode);
      return dish === undefined ? null : dishLine(dish, from, input.amount ?? 1);
    }
    return { name: input.name ?? '', amount: null, unit: null, values: { ...values(0), ...input.values }, foodId: null, usualMealId: null, dishCode: null, dishDay: null };
  };
  return {
    queries: {
      foodDays: (_: unknown, { from, through }: { from: string; through: string }, { session }: Context) => {
        const days = [];
        for (let day = from; day <= through; day = addDays(day, 1)) days.push(dayOf(kitchenOf(session, ordered), day));
        return days;
      },
      /** Yesterday the watch was off; what is usual is known all the same. */
      burnedDays: (_: unknown, { from, through }: { from: string; through: string }) => {
        const days = [];
        for (let day = from; day <= through; day = addDays(day, 1)) {
          const known = day <= today() && day !== addDays(today(), -1);
          const active = 200 + (Number(day.slice(8)) % 7) * 90;
          days.push({ day, resting: known ? 1900 : null, active: known ? active : null, total: known ? 1900 + active : null, usual: 2350 });
        }
        return days;
      },
      foodTable: (_: unknown, __: unknown, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        return { foods: [...kitchen.foods].sort((a, b) => a.name.localeCompare(b.name)), usualMeals: kitchen.usualMeals.map((meal) => usualMealOf(kitchen, meal)) };
      },
    },
    mutations: {
      saveFoodGoal: (_: unknown, { calories }: { calories: number }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        kitchen.goal = calories;
        return { day: dayOf(kitchen, today()), userErrors: [] };
      },
      saveFoodMeal: (_: unknown, { input }: { input: { day: string; kind: Kind; lines: LineInput[]; add?: boolean } }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        const lines = input.lines.map((line) => understood(kitchen, input.day, line));
        if (lines.some((line) => line === null)) return { day: null, userErrors: error('NOT_FOUND', 'No such food.') };
        const meal = `${input.day}/${input.kind}`;
        kitchen.meals.set(meal, [...((input.add && kitchen.meals.get(meal)) || []), ...(lines as Line[])]);
        return { day: dayOf(kitchen, input.day), userErrors: [] };
      },
      removeFoodMeal: (_: unknown, { day, kind }: { day: string; kind: Kind }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        kitchen.meals.delete(`${day}/${kind}`);
        return { day: dayOf(kitchen, day), userErrors: [] };
      },
      saveFood: (_: unknown, { input }: { input: Omit<Food, 'id' | 'values'> & { id?: string; values: Partial<Values> & { kcal: number } } }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        if (kitchen.foods.some((food) => food.id !== input.id && food.name.toLowerCase() === input.name.toLowerCase())) return { food: null, userErrors: error('TAKEN', `${input.name} is in the table already.`) };
        const food = { ...input, id: input.id ?? crypto.randomUUID(), values: { ...values(0), ...input.values } };
        kitchen.foods = [...kitchen.foods.filter(({ id }) => id !== food.id), food];
        return { food, userErrors: [] };
      },
      removeFood: (_: unknown, { id }: { id: string }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        if (kitchen.usualMeals.some((meal) => meal.foods.some(({ foodId }) => foodId === id))) return { removedId: null, userErrors: error('IN_USE', 'It is part of a usual meal.') };
        kitchen.foods = kitchen.foods.filter((food) => food.id !== id);
        return { removedId: id, userErrors: [] };
      },
      saveFoodUsualMeal: (_: unknown, { input }: { input: Omit<UsualMeal, 'id'> & { id?: string } }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        const meal = { ...input, id: input.id ?? crypto.randomUUID() };
        kitchen.usualMeals = [...kitchen.usualMeals.filter(({ id }) => id !== meal.id), meal];
        return { usualMeal: usualMealOf(kitchen, meal), userErrors: [] };
      },
      removeFoodUsualMeal: (_: unknown, { id }: { id: string }, { session }: Context) => {
        const kitchen = kitchenOf(session, ordered);
        kitchen.usualMeals = kitchen.usualMeals.filter((meal) => meal.id !== id);
        return { removedId: id, userErrors: [] };
      },
    },
  };
}
