import { describe, expect, it } from 'vitest';
import type { PlanLeg } from '../api.ts';
import { at, route } from './made.ts';
import { around, placeAt, restOfWay, timeAt } from './way.ts';

describe('the rest of the way', () => {
  it('by bike: the flat, the climbs still ahead and what is unpaved, in steps of 5 minutes', () => {
    expect([restOfWay('RIDE', route(40), 0), restOfWay('RIDE', route(40), 20_000), restOfWay('RIDE', route(40), 40_000)]).toEqual([115, 60, 0]);
    expect(restOfWay('RIDE', route(40), 50_000)).toBe(0);
    // 1000 m up in the first half: nothing of it is left in the second
    const hill = route(40, { climbMeters: 1000, heights: Array.from({ length: 41 }, (_, i) => Math.min(1100, 100 + i * 50)) });
    expect([restOfWay('RIDE', hill, 0), restOfWay('RIDE', hill, 10_000), restOfWay('RIDE', hill, 20_000)]).toEqual([210, 135, 60]);
    const gravel = route(40, { unpaved: [{ fromMeters: 10_000, toMeters: 30_000 }] });
    expect([restOfWay('RIDE', gravel, 0), restOfWay('RIDE', gravel, 20_000), restOfWay('RIDE', gravel, 30_000)]).toEqual([130, 65, 30]);
  });
  it('without heights the climb is spread over the way', () => {
    const plain = route(40, { climbMeters: 1000, alongMeters: [], heights: [] });
    expect([restOfWay('RIDE', plain, 0), restOfWay('RIDE', plain, 20_000)]).toEqual([210, 105]);
  });
  it('small ups and downs are no climb', () => {
    const waves = route(40, { climbMeters: 0, heights: Array.from({ length: 41 }, (_, i) => 100 + (i % 2) * 4) });
    expect(restOfWay('RIDE', waves, 0)).toBe(115);
  });
  it('on foot it is another one', () => {
    expect(restOfWay('HIKE', route(10), 0)).toBe(140);
    expect(restOfWay('HIKE', route(10, { climbMeters: 600, alongMeters: [], heights: [] }), 0)).toBe(210);
  });
});

it('between two places one is where the time is, and nowhere else', () => {
  const anchors = [{ along: 0, at: at(8) }, { along: 20_000, at: at(10) }, { along: 20_000, at: at(11) }, { along: 50_000, at: at(12) }];
  expect([at(6), at(9), at(10, 30), at(11, 30), at(23)].map((minute) => placeAt(anchors, minute))).toEqual([0, 10_000, 20_000, 35_000, 50_000]);
  expect([0, 10_000, 20_000, 50_000].map((along) => timeAt(anchors, along))).toEqual([at(8), at(9), at(10), at(12)]);
});

describe('the way around', () => {
  const ride = (minutes: number, km: number, to: string): PlanLeg => ({ minutes, rideMeters: km * 1000, to, ferry: null, everyMinutes: null, departures: [] });
  const ferry = (minutes: number, name: string, more: Partial<PlanLeg>): PlanLeg => ({ minutes, rideMeters: null, to: null, ferry: name, everyMinutes: null, departures: [], ...more });
  const legs = [ride(40, 10, 'the pier'), ferry(15, 'Green', { everyMinutes: 60 }), ride(30, 8, 'Mill'), ferry(20, 'Blue', { departures: [at(10), at(12), at(14)] }), ride(60, 15, 'the campsite')];

  it('takes the next ferry of a list, and the longest wait for the others', () => {
    expect(around('RIDE', legs, at(8))).toEqual({
      arrivesAt: at(13, 20),
      steps: [
        { when: '8:00', what: 'Ride 10 km to the pier', end: 'there 8:40' },
        { when: 'by 9:40', what: 'Ferry Green', end: 'about every hour' },
        { when: '9:55', what: 'Ride 8 km to Mill', end: 'there 10:25' },
        { when: '12:00', what: 'Ferry Blue', end: 'about 20 min' },
        { when: '12:20', what: 'Ride 15 km to the campsite', end: 'there 13:20' },
      ],
    });
  });
  it('is walked on a day on foot', () => {
    expect(around('HIKE', [ride(90, 6, 'the road')], at(8)).steps[0].what).toBe('Walk 6 km to the road');
  });
  it('needs five minutes at the ferry, and stops at the last one', () => {
    expect(around('RIDE', legs, at(9, 30)).arrivesAt).toBe(at(13, 20));
    expect(around('RIDE', legs, at(9, 31)).arrivesAt).toBe(at(15, 20));
    const late = around('RIDE', legs, at(12));
    expect(late.arrivesAt).toBeNull();
    expect(late.steps.at(-1)).toEqual({ when: '', what: 'No more ferry Blue today', end: 'last 14:00' });
  });
});
