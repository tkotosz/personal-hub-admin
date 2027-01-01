import { expect, it } from 'vitest';
import { easterOf, holidaysOf } from './holidays.ts';

it.each([
  [2000, '2000-04-23'],
  [2008, '2008-03-23'],
  [2024, '2024-03-31'],
  [2025, '2025-04-20'],
  [2026, '2026-04-05'],
  [2027, '2027-03-28'],
  [2028, '2028-04-16'],
  [2038, '2038-04-25'],
])('Easter of %i is on %s', (year, day) => {
  expect(easterOf(year)).toBe(day);
});

it('has the fixed holidays and those that move with Easter', () => {
  expect([...holidaysOf(2027)].sort().map((day) => day.slice(5))).toEqual(['01-01', '03-15', '03-26', '03-29', '05-01', '05-17', '08-20', '10-23', '11-01', '12-24', '12-25', '12-26']);
});
