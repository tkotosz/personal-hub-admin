import type { Coordinate } from '@tkotosz/adventure-kit/map';
import { expect, test } from 'vitest';
import type { PlanDrive } from '../api.ts';
import { directionsAddress, homeOf, isBack, legsOf, stopsOf, stopsText, type Leg } from './drives.ts';

const stop = (name: string, latitude: number, longitude: number) => ({ name, what: null, latitude, longitude });
const [HOME, CHURCH, MILL] = [stop('Home', 44.9, 5.1), stop('The church', 45.38, 6.2), stop('The mill', 45.36, 5.75)];
const drive = (stops: PlanDrive['stops']): PlanDrive => ({ name: 'To the start', stops, minutes: null, distanceMeters: null, line: '' });

test('the address has every stop in its order, encoded', () => {
  expect(directionsAddress(drive([HOME, CHURCH, MILL, HOME]))).toBe('https://www.google.com/maps/dir/?api=1&origin=44.9%2C5.1&destination=44.9%2C5.1&waypoints=45.38%2C6.2%7C45.36%2C5.75&travelmode=driving');
  expect(directionsAddress(drive([HOME, MILL])), 'nothing between').toBe('https://www.google.com/maps/dir/?api=1&origin=44.9%2C5.1&destination=45.36%2C5.75&travelmode=driving');
  expect(stopsText(drive([HOME, CHURCH, MILL]))).toBe('Home → The church → The mill');
});

test('a place two drives stop at is there once', () => {
  expect(stopsOf([drive([HOME, CHURCH, MILL]), drive([CHURCH, MILL, HOME])]).map(({ name }) => name)).toEqual(['Home', 'The church', 'The mill']);
});

/** The side of the straight line a leg bends to: 1 is the left. */
const sideOf = ({ line, middle: [x, y] }: Leg): number => {
  const [[ax, ay], [bx, by]] = [line[0], line.at(-1)!];
  return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
};

test('there and back are two curves between the same places, each with an arrow along it', () => {
  const [there, back, ...more] = legsOf([drive([HOME, MILL]), drive([MILL, HOME])], [], HOME);
  expect(more).toEqual([]);
  expect([there.line[0], there.line.at(-1), there.isBack, back.isBack]).toEqual([[5.1, 44.9], [5.75, 45.36], false, true]);
  expect([sideOf(there), sideOf(back)], 'both to their left').toEqual([1, 1]);
  expect(Math.hypot(there.middle[0] - back.middle[0], there.middle[1] - back.middle[1])).toBeGreaterThan(0.1);
  // to the northeast, and back
  expect(there.turn).toBeCloseTo(-45, -1);
  expect(back.turn - there.turn).toBeCloseTo(180);
});

test('a leg that is driven the same way twice is two curves', () => {
  const legs = legsOf([drive([HOME, CHURCH, MILL]), drive([CHURCH, MILL, HOME])], [], HOME);
  expect(legs.map((leg) => leg.isBack)).toEqual([false, false, true, true]);
  expect(legs[1].middle).not.toEqual(legs[2].middle);
  expect([isBack([drive([HOME, MILL]), drive([MILL, CHURCH])], 1, HOME), isBack([drive([HOME, MILL, HOME])], 0, HOME)], 'further on, and a round of its own').toEqual([false, false]);
});

test('home is where the trip began: on a later day the only drive can be the way back, and so is the one to where the day began', () => {
  const days = [{ drives: [] }, { drives: [drive([HOME, CHURCH])] }, { drives: [drive([MILL, HOME])] }];
  expect([homeOf(days), homeOf([])]).toEqual([HOME, null]);
  expect(isBack(days[2].drives, 0, HOME)).toBe(true);
  const fromTheHut = [drive([CHURCH, MILL]), drive([MILL, CHURCH])];
  expect([isBack(fromTheHut, 0, HOME), isBack(fromTheHut, 1, HOME)]).toEqual([false, true]);
});

test('a curve bends away from the hike', () => {
  const [A, B] = [stop('A', 45, 5), stop('B', 45, 6)];
  // both ends are on the line, and the hike between them is north of it
  const north: Coordinate[] = [[4.95, 44.99], [5.2, 45.05], [5.4, 45.3], [5.5, 45.05], [5.7, 45.3], [6.05, 44.99]];
  expect(sideOf(legsOf([drive([A, B])], north, HOME)[0]), 'to the south').toBe(-1);
  expect(sideOf(legsOf([drive([A, B])], north.map(([x, y]) => [x, 90 - y]), HOME)[0])).toBe(1);
});

test('a stop that is the one before makes no leg, and no drive makes none', () => {
  expect(legsOf([drive([HOME, HOME, MILL])], [], HOME)).toHaveLength(1);
  expect(legsOf([], [], HOME)).toEqual([]);
});
