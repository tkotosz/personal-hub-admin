import { expect, it } from 'vitest';
import { nearer } from './useStay.ts';

/** Where the page is from one moment to the next, in a window of 900: whether what was touched still stays. */
const after = (goal: number, from: number, ...moves: number[]) =>
  moves.reduce<ReturnType<typeof nearer>>((stay, at) => stay && nearer(stay.goal, stay.nearest, at, 900), { goal, nearest: Math.abs(goal - from) }) !== null;

it('stays on the way there, and right beside it', () => {
  expect(after(2000, 0, 400, 1200, 2000)).toBe(true);
  expect(after(2000, 0, 1000, 2000, 1998, 2250)).toBe(true);
  expect(after(0, 1500, 700, 0)).toBe(true);
});

it('ends once the page is scrolled on, or back before it was there', () => {
  expect(after(2000, 0, 1000, 2000, 2301)).toBe(false);
  expect(after(2000, 0, 1000, 2000, 1699)).toBe(false);
  expect(after(2000, 0, 1000, 699)).toBe(false);
  expect(after(500, 500, 801)).toBe(false);
});
