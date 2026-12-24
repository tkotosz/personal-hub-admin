import { describe, expect, it } from 'vitest';
import { countryName, inOrder, linesOnce, newPerYear, polygons, townPath, type VisitedTown } from './api.ts';

const town = (name: string, visitCount: number, firstVisitAt: string): VisitedTown => ({
  id: name, name, country: 'HU', isCollected: true, visitCount, firstVisitAt, lastVisitAt: firstVisitAt,
});
const TOWNS = [town('Zelk', 3, '2025-05-01T10:00:00Z'), town('Ábrán', 1, '2026-02-01T10:00:00Z'), town('Bod', 3, '2026-01-10T10:00:00Z')];
const names = (towns: VisitedTown[]) => towns.map((t) => t.name);

/** A closed square ring as the service gives it: latitude, longitude, latitude, … */
const square = (from: number, to: number) => [from, from, from, to, to, to, to, from, from, from];

describe('towns', () => {
  it('are ordered by the first visit, the visits or the name', () => {
    expect(names(inOrder(TOWNS, 'newest'))).toEqual(['Ábrán', 'Bod', 'Zelk']);
    expect(names(inOrder(TOWNS, 'visits'))).toEqual(['Bod', 'Zelk', 'Ábrán']);
    expect(names(inOrder(TOWNS, 'name'))).toEqual(['Ábrán', 'Bod', 'Zelk']);
  });

  it('are counted by the year they were new in', () => {
    expect(newPerYear(TOWNS)).toEqual([{ year: 2026, count: 2 }, { year: 2025, count: 1 }]);
  });

  it('have an address and the name of their country', () => {
    expect(townPath('relation/7')).toBe('/towns?town=relation%2F7');
    expect(countryName('HU')).toBe('Hungary');
  });
});

describe('the lines of the counties', () => {
  it('are drawn once where two of them meet', () => {
    // two squares side by side
    const lines = linesOnce([[[0, 0], [1, 0], [1, 1], [0, 1]], [[1, 0], [2, 0], [2, 1], [1, 1]]]);
    expect(lines).toEqual([[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], [[1, 0], [2, 0], [2, 1], [1, 1]]]);
  });
});

describe("a town's border", () => {
  it('has the longitude first', () => {
    expect(polygons([[47, 19, 47, 20, 48, 20, 47, 19]])).toEqual([[[[19, 47], [20, 47], [20, 48], [19, 47]]]]);
  });

  it('keeps parts apart, a hole in the part around it, and a part inside a hole', () => {
    const [hole, whole, island, apart] = [square(2, 8), square(0, 10), square(4, 6), square(20, 30)];
    const found = polygons([hole, whole, island, apart]);
    expect(found.map((rings) => rings.map((ring) => ring[0][0]))).toEqual([[0, 2], [4], [20]]);
  });
});
