import { expect, it } from 'vitest';
import { addDays, countdown, dayIn, daysBetween, shortDay, today } from './days.ts';

it('is the local day', () => expect(today(new Date(2031, 0, 5, 23, 59))).toBe('2031-01-05'));

it('counts days across months, years and clock changes', () => {
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(daysBetween('2026-12-14', '2026-12-21')).toBe(7);
  expect(daysBetween('2026-12-14', '2026-12-10')).toBe(-4);
  expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
});

it('writes a day short, and leaves alone what is no day', () => {
  expect(shortDay('2026-12-14')).toBe('Mon 14 Dec');
  expect(shortDay('not a day')).toBe('not a day');
});

it.each([
  ['2026-12-10', '4 days over'],
  ['2026-12-13', '1 day over'],
  ['2026-12-14', 'today'],
  ['2026-12-15', 'tomorrow'],
  ['2026-12-21', 'in 7 days'],
])('says how far %s is', (day, words) => expect(countdown(day, '2026-12-14')).toBe(words));

it('knows the day of a moment in another time zone', () => {
  expect(dayIn('Europe/Paris', '2026-04-30T22:30:00Z')).toBe('2026-05-01');
  expect(dayIn('America/New_York', '2026-04-30T22:30:00Z')).toBe('2026-04-30');
});
