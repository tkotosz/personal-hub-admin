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

it('gives one that is last only a place the others leave, wherever it is in the list', () => {
  const small = { left: 100, top: 60, right: 300, bottom: 104 };
  const last = { ...label([200, 100]), isLast: true };
  expect(placesFor([last, label([202, 100])], small).map((p) => p !== null)).toEqual([false, true]);
  expect(placesFor([last, label([100, 150])], ROOM)[0]).toEqual({ at: { x: 200, y: 100 }, middle: { x: 200, y: 78 } });
  // the others do not keep clear of its line
  const line = { ...label([190, 78], [200, 78], [210, 78]), isLast: true };
  expect(placesFor([line, label([200, 100], [200, 200])], ROOM)[1]?.middle).toEqual({ x: 200, y: 78 });
});

it('lets one that is last stand anywhere along its line where its ends have no room', () => {
  const points: [number, number][] = [[10, 10], [200, 150], [390, 290]];
  const others = [label([50, 48]), label([350, 248])];
  const room = { left: 0, top: 0, right: 400, bottom: 300 };
  const ends = points.map(([x, y]) => label([x, y]));
  const wide = { ...label(...points), width: 260 };
  expect(placesFor([...others, ends[0], ends[2], wide], room)[4]).toBeNull();
  expect(placesFor([...others, ends[0], ends[2], { ...wide, isLast: true }], room)[4]?.at).toEqual({ x: 200, y: 150 });
});

it('goes by the part of the line that is in sight', () => {
  expect(placesFor([label([200, -500], [200, 100])], ROOM)[0]?.at).toEqual({ x: 200, y: 100 });
});

it('fills a line with points, so that none passes under a name unseen', () => {
  expect(closePoints([{ x: 0, y: 0 }, { x: 20, y: 0 }], ROOM).map((p) => Math.round(p.x))).toEqual([0, 7, 13, 20]);
  expect(closePoints([], ROOM)).toEqual([]);
});

it('fills only what of a line is in the room, however far it runs outside', () => {
  const far = 1_000_000;
  const across = closePoints([{ x: -far, y: 100 }, { x: far, y: 100 }], ROOM);
  expect(across.length).toBeGreaterThanOrEqual(50);
  expect(across.length).toBeLessThan(60);
  expect([Math.round(across[0].x), Math.round(across[across.length - 1].x)]).toEqual([8, 400]);
  // past a corner, along an edge, and there and back
  expect(closePoints([{ x: -far, y: 0 }, { x: 0, y: -far }, { x: far, y: -1 }], ROOM)).toEqual([]);
  expect(closePoints([{ x: 200, y: 280 }, { x: 200, y: far }, { x: 200, y: 280 }], ROOM).map((p) => Math.round(p.y))).toEqual([280, 287, 293, 300, 293, 287, 280]);
});
