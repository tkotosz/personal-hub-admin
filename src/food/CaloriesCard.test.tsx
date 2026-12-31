import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import type { Burned } from './api.ts';
import { CaloriesCard, type Calories } from './CaloriesCard.tsx';

const now = new Date(2027, 0, 6, 15);
const text = (day: Partial<Calories['foodDays'][0]>, burned?: Burned) => {
  const foodDay = { day: '2027-01-06', missing: [], complete: true, goal: -200, values: { kcal: 1500, protein: null, carbohydrate: null, fat: null }, ...day };
  return renderToStaticMarkup(<CaloriesCard data={{ foodDays: [foodDay], burned }} now={now} />).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
};
const burned = { day: '2027-01-06', total: 1700, usual: 2400 };

it('says what is left first, and which meals are missing', () => {
  expect(text({ missing: ['DINNER'] }, burned)).toBe('|700 kcal left|1,500 kcal|eaten|2,200 kcal|to eat|1,700 kcal|burned so far|Dinner not entered yet|');
});

it('says how much is over', () => {
  expect(text({ values: { kcal: 2300, protein: null, carbohydrate: null, fat: null } }, burned)).toContain('|100 kcal over|');
});

it('shows what was eaten when the watch says nothing', () => {
  expect(text({})).toBe('|1,500 kcal eaten|');
  expect(text({}, { day: '2027-01-06', total: 900, usual: null })).toBe('|1,500 kcal eaten|900 kcal|burned so far|');
});

it('gives nothing left while the calories of something are not known', () => {
  expect(text({ complete: false }, burned)).toMatch(/^\|1,500 kcal eaten\|.*\|The calories of something are not known yet\|$/);
});

it('says that the ordered lunch waits, until it was eaten', () => {
  expect(text({ missing: ['LUNCH', 'DINNER'], waiting: [{ kcal: 843.8 }] })).toBe('|1,500 kcal eaten|Lunch, 844 kcal, not eaten yet|Dinner not entered yet|');
  expect(text({ missing: ['LUNCH'], waiting: [{ kcal: null }] })).toBe('|1,500 kcal eaten|Lunch not eaten yet|');
  expect(text({ missing: ['LUNCH'], waiting: [{ kcal: 600 }, { kcal: 800 }] })).toBe('|1,500 kcal eaten|Lunch not eaten yet: 2 dishes to choose from|');
  expect(text({ missing: ['LUNCH'], waiting: [] })).toBe('|1,500 kcal eaten|Lunch not entered yet|');
  expect(text({ missing: ['LUNCH'] })).toBe('|1,500 kcal eaten|Lunch not entered yet|');
  expect(text({ missing: ['DINNER'], waiting: [{ kcal: 844 }] })).toBe('|1,500 kcal eaten|Dinner not entered yet|');
});

it('names the day of an answer kept from before', () => {
  expect(text({ day: '2027-01-05', missing: ['DINNER'] }, burned)).toBe('|1,500 kcal eaten|2,200 kcal|to eat|1,700 kcal|burned|Tue 5 Jan|Dinner not entered yet|');
});
