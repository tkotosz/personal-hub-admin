import { expect, test } from 'vitest';
import { setApart, type SignBox } from './apart.ts';

const sign = (x: number, y: number, size = 26): SignBox => ({ x, y, width: size, height: size });
/** Where the signs are afterward. */
const moved = (signs: SignBox[]) => setApart(signs).map(([x, y], i) => ({ ...signs[i], x: signs[i].x + x, y: signs[i].y + y }));
const areApart = (signs: SignBox[]) => signs.every((a, i) => signs.slice(i + 1).every((b) => Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2));

test('signs with room for each of them stay at their places', () => {
  expect(setApart([])).toEqual([]);
  expect(setApart([sign(0, 0), sign(40, 0), sign(40, 50, 42)])).toEqual([[0, 0], [0, 0], [0, 0]]);
});

test('of two at the same place the second one goes beside the first', () => {
  const after = moved([sign(100, 100), sign(100, 100)]);
  expect(after[0]).toEqual(sign(100, 100));
  expect(areApart(after)).toBe(true);
  expect(Math.hypot(after[1].x - 100, after[1].y - 100)).toBeLessThan(40);
});

test('a sign at the end of the way goes toward the others, not over the side of the map', () => {
  const [, , last] = setApart([sign(20, 100), sign(300, 100), sign(300, 100, 30)]);
  expect(last[0]).toBeLessThan(-28);
  expect(Math.abs(last[1])).toBeLessThan(4);
  // also when outward would be nearer
  expect(setApart([sign(20, 100), sign(290, 100), sign(310, 100, 30)])[2][0]).toBeLessThanOrEqual(0);
});

test('many signs at one place are all apart', () => {
  expect(areApart(moved(Array.from({ length: 25 }, (_, i) => sign(200, 200 + (i % 3), i % 4 === 0 ? 42 : 26))))).toBe(true);
});
