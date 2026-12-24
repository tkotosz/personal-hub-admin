import { expect, it } from 'vitest';
import { allergensText, besideLunch, coursesText, lunchDay, lunchOf, lunchPath, nutritionText, type LunchDish } from './lunches.ts';

const dish = (more: Partial<LunchDish> = {}): LunchDish => ({ code: 'P', name: 'Soup, Rice', menu: null, quantity: 1, price: 2415, kcal: 800, photo: null, courses: [], ...more });

it('opens a lunch at an address of its own, whatever its code', () => {
  expect(lunchPath({ day: '2027-01-04', code: 'P' })).toBe('/food/lunches?lunch=2027-01-04/P');
  const odd = { day: '2027-01-04', code: 'A&B/1 ő' };
  expect(lunchOf(new URL(lunchPath(odd), 'https://hub.example').searchParams.get('lunch'))).toEqual(odd);
  for (const text of [null, '', 'P', '2027-01-04', '2027-01-04/', '2027-13-04/P']) expect(lunchOf(text), String(text)).toBeNull();
});

it('says when it was, how much came and what it cost', () => {
  expect(besideLunch({ day: '2027-01-04', dish: dish() }, '2027-02-01')).toBe('Mon 4 Jan · P · 2,415 Ft');
  expect(besideLunch({ day: '2027-01-04', dish: dish({ quantity: 2 }) }, '2027-02-01')).toBe('Mon 4 Jan · P, 2 portions · 2,415 Ft');
  expect(lunchDay('2026-12-18', '2027-02-01')).toBe('Fri 18 Dec 2026');
});

it('names the courses only when the name does not', () => {
  const courses = ['Oatmeal', 'Soup', 'Salad'].map((name) => ({ name }));
  expect(coursesText(dish({ courses, name: 'Full day' }))).toBe('Oatmeal, Soup, Salad');
  expect(coursesText(dish({ courses, name: 'Oatmeal / Soup / Salad' }))).toBeNull();
  expect(coursesText(dish({ courses, menu: 'Menu 1' }))).toBeNull();
  expect(coursesText(dish({ courses: courses.slice(1) }))).toBeNull();
});

it('leaves out nutrition nobody knows, and never says "none" of unknown allergens', () => {
  expect(nutritionText({ protein: 21.55, carbohydrate: 40, sugar: 0, fat: null, saturates: null, fiber: null, salt: null })).toBe('21.6 g protein, 40 g carbohydrate, 0 g of it sugar');
  expect(allergensText(['GLUTEN', 'MILK'])).toBe('gluten, milk');
  expect(allergensText([])).toBe('none');
  expect(allergensText(null)).toBe('not known');
});
