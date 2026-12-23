import { describe, expect, it } from 'vitest';
import { inOrder, newPerYear, summitPath, type VisitedSummit } from './api.ts';

const summit = (id: string, elevationMeters: number | null, visitCount: number, firstVisitAt: string): VisitedSummit => ({
  id, kind: 'PEAK', name: id, elevationMeters, latitude: 47, longitude: 19, visitCount, firstVisitAt, lastVisitAt: firstVisitAt, visits: [],
});
const SUMMITS = [
  summit('low', 210, 3, '2025-05-01T10:00:00Z'),
  summit('unknown', null, 3, '2026-02-01T10:00:00Z'),
  summit('high', 940, 1, '2026-01-10T10:00:00Z'),
];
const ids = (summits: VisitedSummit[]) => summits.map((s) => s.id);

describe('summits', () => {
  it('are ordered by the first visit, the height or the visits', () => {
    expect(ids(inOrder(SUMMITS, 'newest'))).toEqual(['unknown', 'high', 'low']);
    expect(ids(inOrder(SUMMITS, 'highest'))).toEqual(['high', 'low', 'unknown']);
    expect(ids(inOrder(SUMMITS, 'visits'))).toEqual(['unknown', 'low', 'high']);
  });

  it('are counted by the year they were new in', () => {
    expect(newPerYear(SUMMITS)).toEqual([{ year: 2026, count: 2 }, { year: 2025, count: 1 }]);
    expect(newPerYear([])).toEqual([]);
  });

  it("keep the slash of OpenStreetMap's id out of the address", () => {
    expect(summitPath('node/7')).toBe('/summits?summit=node%2F7');
  });
});
