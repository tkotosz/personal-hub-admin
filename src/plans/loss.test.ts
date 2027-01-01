import { expect, test } from 'vitest';
import { lossOf, lossOfAll } from './loss.ts';

const way = (climbMeters: number, ...heights: number[]) => ({ climbMeters, heights });

test('a way goes down what it climbs, and how much lower than its start it ends', () => {
  expect([lossOf(way(300, 100, 400, 250)), lossOf(way(300, 400, 100)), lossOf(way(0, 900, 200)), lossOf(way(50, 100, 600)), lossOf(way(300))]).toEqual([150, 600, 700, 0, null]);
});

test('a trip adds up its days, and says nothing when one with a climb does not say it', () => {
  expect(lossOfAll([way(300, 100, 250), null, way(0), way(0, 900, 200)])).toBe(850);
  expect(lossOfAll([way(300, 100, 250), way(240)])).toBeNull();
  expect([lossOfAll([]), lossOfAll([null, way(0)])]).toEqual([null, null]);
});
