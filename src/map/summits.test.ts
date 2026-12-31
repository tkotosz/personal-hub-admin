import { describe, expect, it } from 'vitest';
import { lowerOnes } from './summits.ts';
import type { Peak } from './types.ts';

const peak = (id: number, longitude: number, isReached = false): Peak => ({ id: `p${id}`, name: `Peak ${id}`, latitude: 47.1, longitude, elevationMeters: id, isReached });
const many = (count: number, from: number, longitude: number, isReached = false) => Array.from({ length: count }, (_, i) => peak(from + i, longitude, isReached));

describe('the peaks that only come when close', () => {
  it('are none where there are few', () => {
    expect(lowerOnes(many(100, 0, 19.1)).size).toBe(0);
  });

  it('are all but the highest of their square, whatever the squares beside it have', () => {
    const lower = lowerOnes([...many(130, 0, 19.1), ...many(5, 1000, 19.6)]);
    expect([...lower].sort()).toEqual(many(30, 0, 19.1).map((p) => p.id).sort());
  });

  it('are never the reached ones', () => {
    expect(lowerOnes([...many(120, 0, 19.1, true), ...many(100, 500, 19.1)]).size).toBe(0);
  });
});
