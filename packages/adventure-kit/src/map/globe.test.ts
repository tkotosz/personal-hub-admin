import { describe, expect, it } from 'vitest';
import { isInSight, sideOf } from './globe.ts';

describe('the side of the globe to turn to', () => {
  it('is left to the map when the points fit in sight', () => {
    expect(sideOf([[-9, 38], [30, 60]])).toBeNull();
    expect(sideOf([])).toBeNull();
  });

  it('is the one with most of the points', () => {
    const [longitude, latitude] = sideOf([[19, 47], [16, 48], [12, 46], [14, 44], [139, 35], [-122, 37]])!;
    expect(longitude).toBeGreaterThan(0);
    expect(longitude).toBeLessThan(40);
    expect(latitude).toBeGreaterThan(40);
  });
});

it('knows what is behind the globe', () => {
  expect([[14, 44], [60, 10], [-160, 10], [104, 0]].map(([longitude, latitude]) => isInSight([14, 42], [longitude, latitude]))).toEqual([true, true, false, false]);
});
