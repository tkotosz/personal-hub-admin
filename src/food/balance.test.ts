import { describe, expect, it } from 'vitest';
import type { FoodDay, MealKind } from './api.ts';
import { goalText, leftOf, leftText, targetOf } from './balance.ts';

const now = '2027-01-06';
const day = (missing: MealKind[], more: Partial<FoodDay> = {}): FoodDay => ({
  day: now, meals: [], missing, waiting: [], values: { kcal: 1500, protein: null, carbohydrate: null, fat: null }, complete: true, goal: 0, ...more,
});

describe('the target', () => {
  it('is what is usually burned and the goal', () => {
    expect(targetOf(-300, { day: now, total: 900, usual: 2400 })).toBe(2100);
    expect(targetOf(200, { day: now, total: null, usual: 2400 })).toBe(2600);
  });

  it('is not known without the numbers of the watch', () => {
    expect(targetOf(-300, { day: now, total: 900, usual: null })).toBeNull();
    expect(targetOf(-300, undefined)).toBeNull();
  });
});

describe('what is left', () => {
  it('counts today with what is still to come', () => {
    expect(leftOf(day(['DINNER']), 2100, now)).toBe(600);
    expect(leftOf(day([]), 1400, now)).toBe(-100);
  });

  it('is not told of a past day with a meal missing', () => {
    expect(leftOf(day(['DINNER'], { day: '2027-01-05' }), 2100, now)).toBeNull();
    expect(leftOf(day([], { day: '2027-01-05' }), 2100, now)).toBe(600);
  });

  it('is not told while something is not known', () => {
    expect(leftOf(day([], { complete: false }), 2100, now)).toBeNull();
    expect(leftOf(day([]), null, now)).toBeNull();
  });
});

it('writes them', () => {
  expect(leftText(850)).toBe('850 kcal left');
  expect(leftText(-0.4)).toBe('0 kcal left');
  expect(leftText(-120)).toBe('120 kcal over');
  expect(goalText(0)).toBe('as many as you burn: the weight stays');
  expect(goalText(-300)).toBe('300 fewer than you burn: about 0.3 kg a week less');
  expect(goalText(500)).toBe('500 more than you burn: about 0.5 kg a week more');
});
