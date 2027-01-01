import { describe, expect, it } from 'vitest';
import { encoded } from './polyline.ts';
import { drawable, shaded, townAreas } from './shading.ts';
import type { Ring } from './shapes.ts';

const square = (west: number, south: number, size: number): Ring => [[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]];
const place = (id: string, dayCount: number, visited = dayCount > 0) => ({ id, name: id, visited, dayCount, townCount: null, visitedTownCount: 0 });
const town = (id: string, visited: boolean, passed = false) => ({ id, name: id, visited, passed });

describe('the color of a place', () => {
  it('decodes borders, a ring in another as a hole', () => {
    const rings = [square(4, 44, 1), square(3, 43, 5)];
    const lines = rings.map(encoded);
    expect(drawable(new Map([['relation/1', lines]])).get('relation/1')).toEqual([[rings[1], rings[0]]]);
  });

  it('is stronger with more days, a mark alone the lightest, and none where the owner was not', () => {
    const shapes = new Map(['a', 'b', 'c', 'd'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const areas = shaded([place('a', 100), place('b', 9), place('c', 0, true), place('d', 0), place('no shape', 5)], shapes);
    expect(areas.map((a) => a.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(areas[0].strength).toBe(1);
    expect(areas[1].strength).toBeCloseTo(0.5);
    expect(areas[2].strength).toBe(0);
    expect(areas[3].strength).toBeNull();
  });

  it('goes by the share of the towns visited, a region without any the lightest', () => {
    const shapes = new Map(['a', 'b', 'c', 'd', 'e'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const region = (id: string, visitedTownCount: number, townCount: number, dayCount: number) => ({ ...place(id, dayCount), visitedTownCount, townCount });
    const areas = shaded([region('a', 10, 20, 1), region('b', 25, 100, 90), region('c', 0, 50, 4), region('d', 0, 50, 0), region('e', 0, 0, 2)], shapes, 'towns');
    expect(areas.map((a) => a.strength)).toEqual([1, 0.5, 0, null, 0]);
  });

  it('fills a visited town, a passed one pale, and leaves the others their border only', () => {
    const shapes = new Map(['been', 'passed', 'never'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const areas = townAreas([town('been', true), town('passed', false, true), town('never', false), town('no shape', true)], shapes);
    expect(areas.map((a) => a.strength)).toEqual([expect.any(Number), 'pale', null]);
  });
});
