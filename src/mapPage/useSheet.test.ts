import { expect, it } from 'vitest';
import { heightOf, nearest, next } from './useSheet.ts';

it('rests at the height nearest to where it was let go', () => {
  const room = 700;
  expect(nearest(0, room)).toBe('peek');
  expect(nearest(heightOf('half', room) - 40, room)).toBe('half');
  expect(nearest(heightOf('half', room) + 40, room)).toBe('half');
  expect(nearest(room, room)).toBe('full');
});

it('goes up with each tap on the grip, and down from the top', () => {
  expect([next('peek'), next('half'), next('full')]).toEqual(['half', 'full', 'peek']);
});
