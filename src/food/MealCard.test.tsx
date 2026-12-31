import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Meal, WaitingDish } from './api.ts';
import { MealCard } from './MealCard.tsx';

const nothing = () => {};
const text = (waiting: WaitingDish[], meal?: Meal) =>
  renderToStaticMarkup(<MealCard day="2027-03-13" kind="LUNCH" meal={meal} waiting={waiting} busy={false} onTell={nothing} onLook={nothing} onAte={nothing} onNothing={nothing} />)
    .replace(/<[^>]+>/g, '|')
    .replace(/\|+/g, '|');
const dish = (day: string, code: string, more: Partial<WaitingDish> = {}): WaitingDish => ({ day, code, name: `Dish ${code}`, portions: 1, kcal: 600, photo: null, ...more });
const nothingEaten: Meal = { kind: 'LUNCH', lines: [], kcal: 0 };

it('has one button for the only dish', () => {
  expect(text([dish('2027-03-13', 'A')])).toBe('|Lunch|Change|Ordered, not eaten yet|Dish A|A|600 kcal|Ate it|Nothing eaten|');
});

it('has a button for each of several dishes, those of the day first', () => {
  expect(text([dish('2027-03-12', 'B', { portions: 2 }), dish('2027-03-13', 'A')])).toBe(
    '|Lunch|Change|Ordered, not eaten yet|Dish A|A|600 kcal|Ate it|From Friday, not eaten yet|Dish B|B · 2 portions|600 kcal|Ate it|Nothing eaten|',
  );
});

it('offers what is left on a day without an order, as much as is left', () => {
  expect(text([dish('2027-03-12', 'B', { portions: 0.5 })])).toBe('|Lunch|Add|From Friday, not eaten yet|Dish B|B · half a portion|300 kcal|Ate it|Nothing eaten|');
});

it('still offers what is left once the lunch is told', () => {
  expect(text([dish('2027-03-12', 'B')], nothingEaten)).toBe('|Lunch|Change|Nothing eaten|From Friday, not eaten yet|Dish B|B|600 kcal|Ate it|');
});

it('says that nobody told of it', () => {
  expect(text([])).toBe('|Lunch|Add|Not entered yet. |Nothing eaten|');
});
