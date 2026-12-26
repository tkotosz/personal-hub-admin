import { expect, it } from 'vitest';
import { dayAndTime, firsts, numbers } from './cardWords.ts';
import { inGroups, isRecent } from './cardDetails.ts';
import type { Overview } from './overview.ts';

const activity = (numbers: Partial<Overview>): Overview => ({
  id: 'a', name: 'Made up', sport: 'hiking', startedAt: '2026-12-20T10:12:00', durationSeconds: 9840, distanceMeters: 7800, elevationGainMeters: 412, ends: null, ...numbers,
});

it('says the time of day in this year, and the year of another', () => {
  const now = new Date('2026-12-26T12:00:00');
  expect(dayAndTime('2026-12-20T10:12:00', now)).toBe('Sun 20 Dec, 10:12');
  expect(dayAndTime('2025-12-20T10:12:00', now)).toBe('Sat 20 Dec 2025');
});

it('leaves out the numbers an activity does not have', () => {
  expect(numbers(activity({}))).toEqual([{ value: '7.8 km', of: 'distance' }, { value: '2h 44m', of: 'time' }, { value: '412 m', of: 'climb' }]);
  expect(numbers(activity({ distanceMeters: 0, elevationGainMeters: null })).map((n) => n.of)).toEqual(['time']);
  expect(numbers(activity({ elevationGainMeters: 0.3 })).map((n) => n.of)).toEqual(['distance', 'time']);
});

it('says what was new, and nothing when nothing was', () => {
  expect(firsts({ newSummits: [], newTowns: [] })).toEqual([]);
  expect(firsts({ newSummits: ['Kettle Hill', 'Lantern Rock'], newTowns: ['Sainte-Plume'] }).map((f) => f.words)).toEqual([
    'First time on Kettle Hill, Lantern Rock',
    'New town: Sainte-Plume',
  ]);
  expect(firsts({ newSummits: [], newTowns: ['A', 'B', 'C', 'D'] })[0].words).toBe('4 new towns: A, B, C, D');
  expect(firsts({ newSummits: [], newTowns: ['A', 'B', 'C', 'D', 'E'] })[0].words).toBe('5 new towns: A, B, C and 2 more');
});

it('asks again for the details of a recent activity', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  expect(isRecent({ startedAt: '2026-12-25T08:00:00Z' }, now)).toBe(true);
  expect(isRecent({ startedAt: '2026-12-23T08:00:00Z' }, now)).toBe(false);
});

it('groups the cards that are asked for together', () => {
  expect(inGroups([])).toEqual([]);
  expect(inGroups(Array.from({ length: 23 }, (_, i) => i)).map((g) => g.length)).toEqual([10, 10, 3]);
});
