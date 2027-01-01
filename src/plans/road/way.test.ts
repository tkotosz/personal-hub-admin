import { describe, expect, it } from 'vitest';
import type { PlanLeg } from '../api.ts';
import { at, route, time, version, withTimes } from './made.ts';
import { anchorsOf, around, placeAt, restOfWay, timeAt } from './way.ts';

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

describe('where one is when', () => {
  const along = (day: Parameters<typeof anchorsOf>[0]) => anchorsOf(day).anchors.map((anchor) => [anchor.along / 1000, anchor.at]);

  it('takes the times at a kilometer, the start before them and the arrival after them', () => {
    const day = withTimes([time(at(7), 'Breakfast'), time(at(8), 'Leave the campsite'), time(at(10), 'Mill', { alongMeters: 30_000 }), time(at(12), 'Camping at the Lock'), time(at(20), 'Supper')], { route: route(50) });
    expect(along(day)).toEqual([[0, at(8)], [30, at(10)], [50, at(12)]]);
    const { anchors, isGuess } = anchorsOf(day);
    expect(isGuess).toBe(false);
    expect([placeAt(anchors, at(6)), placeAt(anchors, at(9)), placeAt(anchors, at(11)), placeAt(anchors, at(23))]).toEqual([0, 15_000, 40_000, 50_000]);
    expect([timeAt(anchors, 0), timeAt(anchors, 15_000), timeAt(anchors, 50_000)]).toEqual([at(8), at(9), at(12)]);
  });
  it('starts when the train arrives, and stays where the boat leaves until it is there', () => {
    const day = withTimes([time(at(6), 'Train', { kind: 'FIXED', arrivesAt: at(9) }), time(at(11), 'Boat', { kind: 'FIXED', alongMeters: 20_000, arrivesAt: at(12) }), time(at(13), 'At the campsite', { alongMeters: 30_000 })], { route: route(30) });
    expect(along(day)).toEqual([[0, at(9)], [20, at(11)], [20, at(12)], [30, at(13)]]);
    expect(placeAt(anchorsOf(day).anchors, at(11, 30))).toBe(20_000);
  });
  it('without a kilometer in the times it starts when the last train arrives, or one leaves after it', () => {
    const train = (when: number, arrivesAt: number) => time(when, 'Train', { kind: 'FIXED', arrivesAt });
    const start = (...times: Parameters<typeof withTimes>[0]) => along(withTimes(times, { route: route(50), versions: [version('The plan', times, { endsThere: false })] }))[0];
    expect(start(train(at(6), at(11, 20)))).toEqual([0, at(11, 20)]);
    expect(start(time(at(5, 30), 'Leave home'), train(at(6), at(8)), train(at(8, 20), at(11)))).toEqual([0, at(11)]);
    expect(start(train(at(6), at(8)), time(at(10, 25), 'Umbrella Row'))).toEqual([0, at(10, 25)]);
    expect(start(train(at(6), at(8)), time(at(8, 30), 'Coffee'), time(at(9), 'Start at the station'), time(at(12), 'Lunch'))).toEqual([0, at(9)]);
    // two hours and more before the train home: it is for after the ride
    expect(start(time(at(10), 'The old harbor'), time(at(14), 'Leave for the port'), train(at(17), at(20)))).toEqual([0, at(14)]);
    expect(start(time(at(8), 'Leave'), time(at(11), 'Mill'), time(at(12), 'Leave the mill'))).toEqual([0, at(8)]);
    const ride = withTimes([train(at(6), at(11, 20))], { route: route(50) });
    expect([placeAt(anchorsOf(ride).anchors, at(10)), anchorsOf(ride).isGuess, anchorsOf(ride).isEndGuess]).toEqual([0, false, true]);
  });
  it('is at the end when the rest of the ride has to be done', () => {
    const day = withTimes([time(at(8), 'Leave'), time(at(18), 'Train', { kind: 'FIXED', isRestOfRide: true, beThereBy: at(17, 45) })], { route: route(60) });
    expect(along(day)).toEqual([[0, at(8)], [60, at(17, 45)]]);
  });
  it('works out from the pace what the times do not say', () => {
    expect(along(withTimes([], { route: route(40) }))).toEqual([[0, at(8, 30)], [40, at(10, 25)]]);
    expect(anchorsOf(withTimes([], { route: route(40) }))).toMatchObject({ isGuess: true, isEndGuess: true });
    expect(anchorsOf(withTimes([], { route: route(40) }), 60).anchors).toEqual([{ along: 0, at: at(9, 30) }, { along: 40_000, at: at(11, 25) }]);
    const noStart = withTimes([time(at(12), 'Over the top', { kind: 'AIM', alongMeters: 20_000 })], { route: route(40), versions: [version('The plan', [time(at(12), 'Over the top', { kind: 'AIM', alongMeters: 20_000 })], { endsThere: false })] });
    expect(along(noStart)).toEqual([[0, at(11, 5)], [20, at(12)], [40, at(13)]]);
  });
  it('nobody has to be at a road when it closes', () => {
    const day = withTimes([time(at(8), 'Leave'), time(at(9), 'Closes', { kind: 'CLOSES', alongMeters: 10_000 }), time(at(10), 'Mill', { alongMeters: 20_000 })], { route: route(20) });
    expect(along(day)).toEqual([[0, at(8)], [20, at(10)]]);
  });
  it('a day without a way stays where it is', () => expect(along(withTimes([time(at(9), 'Museum')]))).toEqual([[0, at(8, 30)]]));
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
