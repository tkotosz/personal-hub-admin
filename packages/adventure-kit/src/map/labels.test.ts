import { expect, it } from 'vitest';
import { closePoints, placesFor, type Label } from './labels.ts';

const ROOM = { left: 0, top: 0, right: 400, bottom: 300 };
const label = (...points: [number, number][]): Label => ({ points: points.map(([x, y]) => ({ x, y })), width: 80, height: 20 });

it('puts a name above the highest point of its line', () => {
  expect(placesFor([label([100, 150], [200, 100], [300, 150])], ROOM)).toEqual([{ at: { x: 200, y: 100 }, middle: { x: 200, y: 78 } }]);
});

it('goes to another side where there is no room above, or a line is there', () => {
  expect(placesFor([label([200, 10], [200, 100])], ROOM)).toEqual([{ at: { x: 200, y: 100 }, middle: { x: 200, y: 122 } }]);
  const other = label([190, 78], [200, 78], [210, 78]);
  expect(placesFor([label([200, 100], [200, 200]), other], ROOM)[0]?.middle).toEqual({ x: 200, y: 222 });
});

it('leaves out a name that would lie over another one, and one whose line is out of sight', () => {
  const small = { left: 100, top: 60, right: 300, bottom: 104 };
  expect(placesFor([label([200, 100]), label([202, 100]), label([500, 100])], small).map((p) => p !== null)).toEqual([true, false, false]);
});

it('goes by the part of the line that is in sight', () => {
  expect(placesFor([label([200, -500], [200, 100])], ROOM)[0]?.at).toEqual({ x: 200, y: 100 });
});

it('fills a line with points, so that none passes under a name unseen', () => {
  expect(closePoints([{ x: 0, y: 0 }, { x: 20, y: 0 }], 8).map((p) => Math.round(p.x))).toEqual([0, 7, 13, 20]);
  expect(closePoints([])).toEqual([]);
});
