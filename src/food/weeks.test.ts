import { describe, expect, it } from 'vitest';
import { addDays, mondayOf } from '../ui/days.ts';
import type { DaySum, MealKind } from './api.ts';
import { WEEKS, weeksOf, windowOf } from './weeks.ts';

const sum = (day: string, kcal: number, missing: MealKind[] = [], more: Partial<DaySum> = {}): DaySum => ({
  day, missing, complete: true, goal: -200, values: { kcal, protein: null, carbohydrate: null, fat: null }, meals: [{ kind: 'LUNCH', ordered: true }], ...more,
});
const now = '2027-01-07';

it('finds the Monday of a week', () => {
  expect(['2027-01-04', '2027-01-10', '2027-01-01'].map(mondayOf)).toEqual(['2027-01-04', '2027-01-04', '2026-12-28']);
});

it('asks for whole weeks up to the one shown', () => {
  expect(windowOf('2027-01-04')).toEqual({ from: addDays('2027-01-04', -7 * (WEEKS - 1)), through: '2027-01-10' });
});

describe('a week', () => {
  const [before, week] = weeksOf(
    [
      sum('2027-01-03', 900, ['BREAKFAST', 'DINNER']),
      sum('2027-01-04', 2000),
      sum('2027-01-05', 2400),
      sum('2027-01-06', 800, ['BREAKFAST', 'DINNER']),
      sum('2027-01-07', 1000),
      sum('2027-01-08', 0),
    ],
    [
      { day: '2027-01-04', total: 2500, usual: 2300 },
      { day: '2027-01-05', total: null, usual: 2300 },
    ],
    [
      { day: '2027-01-03', price: 1000 },
      { day: '2027-01-04', price: 2500 },
      { day: '2027-01-08', price: 3000 },
    ],
    now,
  );

  it('averages its whole days that are over', () => {
    expect(week).toMatchObject({ monday: '2027-01-04', wholeDays: 2, eaten: 2200, target: 2100, burned: 2500 });
  });

  it('counts every lunch ordered for it, also those to come', () => {
    expect([before.lunches, before.spent, week.lunches, week.spent]).toEqual([1, 1000, 2, 5500]);
  });

  it('says what is known of each day', () => {
    expect(week.days.map((day) => day.state)).toEqual(['whole', 'whole', 'partly', 'whole', 'to come']);
    expect(week.days[2].lunchOnly).toBe(true);
  });

  it('has no average without a whole day', () => {
    expect(before).toMatchObject({ wholeDays: 0, eaten: null, target: null, burned: null });
  });
});

it('does not take unknown calories for a whole day, nor a day without a meal', () => {
  const [week] = weeksOf([sum('2027-01-04', 500, [], { complete: false }), sum('2027-01-05', 0, ['BREAKFAST', 'LUNCH', 'DINNER'], { meals: [] })], [], [], now);
  expect(week.days.map((day) => day.state)).toEqual(['partly', 'nothing']);
  expect(week.days.map((day) => day.lunchOnly)).toEqual([true, false]);
});
