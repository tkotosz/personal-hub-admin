import { describe, expect, it } from 'vitest';
import type { Near, Spot, SpotRoute } from './api.ts';
import { distance, lengthText, nearText, neighborsOf } from './near.ts';

const PLACE = { route: null };
const way = (km: number, isExact = true): { route: SpotRoute } => ({ route: { isExact, meters: km * 1000, lines: [] } });
/** Kilometers: how far away, how far along the one asked about, how far along the other. */
const near = (away: number, here: number | null = null, there: number | null = null) => {
  const meters = (km: number | null) => (km === null ? null : km * 1000);
  return { meters: away * 1000, alongMeters: meters(here), alongSpotMeters: meters(there) };
};

describe('the lengths', () => {
  it('are as exact as they need to be', () => {
    expect([12, 340, 940, 960, 3420, 3000, 9960, 12_345, 1_234_567].map((m) => distance(m))).toEqual(['100 m', '300 m', '900 m', '1 km', '3.4 km', '3 km', '10 km', '12 km', '1 235 km']);
    expect(distance(3420, false)).toBe('3 km');
  });
  it('of a rough line are the least it can be', () => {
    expect(lengthText({ isExact: true, meters: 34_200 })).toBe('34 km');
    expect(lengthText({ isExact: false, meters: 230_400 })).toBe('over 230 km');
  });
});

describe('what is near', () => {
  it('a route, away from it', () => {
    expect(nearText(near(12, 398), way(400), PLACE)).toBe('12 km away, near the end of this route');
    expect(nearText(near(0.4, 11), way(400), PLACE)).toBe('400 m away, near the start of this route');
    expect(nearText(near(12, 120), way(400), PLACE)).toBe('12 km away, near km 120 of this route');
    expect(nearText(near(12, 120, 30), way(400), way(60))).toBe('12 km away, near km 120 of this route');
    expect(nearText(near(3, 120, 0), way(400), way(60))).toBe('Its start is 3 km away, near km 120 of this route');
    expect(nearText(near(3, 400, 60), way(400), way(60))).toBe('Its end is 3 km away, near the end of this route');
  });

  it('a route, and meeting it', () => {
    expect(nearText(near(0, 120, 30), way(400), way(60))).toBe('Crosses it at km 120');
    expect(nearText(near(0.099, 1, 30), way(400), way(60))).toBe('Crosses near the start of this route');
    expect(nearText(near(0.1, 120, 30), way(400), way(60))).toBe('100 m away, near km 120 of this route');
    expect(nearText(near(0, 120, 0), way(400), way(60))).toBe('Starts on it, at km 120');
    expect(nearText(near(0, 400, 60), way(400), way(60))).toBe('Ends near the end of this route');
    expect(nearText(near(0, 120), way(400), PLACE)).toBe('On this route, at km 120');
    expect(nearText(near(0, 400), way(400), PLACE)).toBe('On this route, near its end');
  });

  it('a place', () => {
    expect(nearText(near(12), PLACE, PLACE)).toBe('12 km away');
    expect(nearText(near(0), PLACE, PLACE)).toBe('In the same place');
    expect(nearText(near(3, null, 0), PLACE, way(60))).toBe('Its start is 3 km from here');
    expect(nearText(near(3, null, 30), PLACE, way(60))).toBe('3 km away, near its km 30');
    expect(nearText(near(0, null, 0), PLACE, way(60))).toBe('Starts here');
    expect(nearText(near(0, null, 60), PLACE, way(60))).toBe('Ends here');
    expect(nearText(near(0, null, 30), PLACE, way(60))).toBe('Goes through here, at its km 30');
  });

  it('says "about" when a line is not exact', () => {
    for (const [own, other] of [[way(400, false), way(60)], [way(400), way(60, false)]]) {
      expect(nearText(near(0, 120, 30), own, other)).toBe('Crosses it at about km 120');
      expect(nearText(near(3.4, 120, 0), own, other)).toBe('Its start is about 3 km away, near km 120 of this route');
      expect(nearText(near(12, 120, 30), own, other)).toBe('About 12 km away, near km 120 of this route');
    }
    expect(nearText(near(3.4, null, 0), PLACE, way(60, false))).toBe('Its start is about 3 km from here');
    expect(nearText(near(0, null, 30), PLACE, way(60, false))).toBe('Goes through here, at about its km 30');
  });

  it('has a start and an end that fit the route', () => {
    // two kilometers, a few percent of a long one, never more than a quarter of a short one
    const at = (km: number, length: number) => nearText(near(5, km), way(length), PLACE).replace('5 km away, near ', '');
    expect([1.9, 2.1, 27.9, 28.1].map((km) => at(km, 30))).toEqual(['the start of this route', 'km 2 of this route', 'km 28 of this route', 'the end of this route']);
    expect([29, 31, 969, 971].map((km) => at(km, 1000))).toEqual(['the start of this route', 'km 31 of this route', 'km 969 of this route', 'the end of this route']);
    expect([0.4, 0.6, 1.4, 1.6].map((km) => at(km, 2))).toEqual(['the start of this route', 'km 1 of this route', 'km 1 of this route', 'the end of this route']);
  });
});

it('the neighbors keep the order of the service, without one the page does not have', () => {
  const spot = (id: string) => ({ id, route: null }) as Spot;
  const spots = ['c', 'a', 'b'].map(spot);
  const found = ['b', 'new', 'c'].map((id, i): Near => ({ id, ...near(i + 2) }));
  expect(neighborsOf(spots[1], found, spots).map((n) => [n.spot.id, n.text])).toEqual([['b', '2 km away'], ['c', '4 km away']]);
});
