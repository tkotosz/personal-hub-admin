import { encoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import { expect, test } from 'vitest';
import type { PlanDrive } from '../api.ts';
import { directionsAddress, lineOfDrive, roadsOnce, stopsOf, stopsText } from './drives.ts';

const stop = (name: string, latitude: number, longitude: number) => ({ name, what: null, latitude, longitude });
const [HOME, CHURCH, MILL] = [stop('Home', 44.9, 5.1), stop('The church', 45.38, 6.2), stop('The mill', 45.36, 5.75)];
const drive = (stops: PlanDrive['stops'], line = ''): PlanDrive => ({ name: 'To the start', stops, minutes: null, distanceMeters: null, line });

test('the address has every stop in its order, encoded', () => {
  expect(directionsAddress(drive([HOME, CHURCH, MILL, HOME]))).toBe('https://www.google.com/maps/dir/?api=1&origin=44.9%2C5.1&destination=44.9%2C5.1&waypoints=45.38%2C6.2%7C45.36%2C5.75&travelmode=driving');
  expect(directionsAddress(drive([HOME, MILL])), 'nothing between').toBe('https://www.google.com/maps/dir/?api=1&origin=44.9%2C5.1&destination=45.36%2C5.75&travelmode=driving');
  expect(stopsText(drive([HOME, CHURCH, MILL]))).toBe('Home → The church → The mill');
});

test('a drive goes along its line, or straight from stop to stop', () => {
  expect(lineOfDrive(drive([HOME, MILL]))).toEqual([[5.1, 44.9], [5.75, 45.36]]);
  expect(lineOfDrive(drive([HOME, MILL], encoded([[5.1, 44.9], [5.3, 45.2], [5.75, 45.36]])))).toHaveLength(3);
});

test('a place two drives stop at is there once', () => {
  expect(stopsOf([drive([HOME, CHURCH, MILL]), drive([CHURCH, MILL, HOME])]).map(({ name }) => name)).toEqual(['Home', 'The church', 'The mill']);
});

test('a road that is driven twice is drawn once', () => {
  const there: Coordinate[] = [[5, 45], [5.1, 45], [5.1, 45.1]];
  expect(roadsOnce([there, there.toReversed()]), 'the same way home').toHaveLength(1);
  const [, other] = roadsOnce([there, [[5.1, 45.1], [5.1, 45], [5.2, 45]]]);
  expect(other[0][0], 'only from where it leaves the road').toBeCloseTo(5.1, 2);
  expect(other.at(-1)).toEqual([5.2, 45]);
  expect(other.every(([, latitude]) => latitude < 45.001)).toBe(true);
});

test('a drive that comes back along its own road is drawn once, and one that leaves a road twice in two parts', () => {
  expect(roadsOnce([[[5, 45], [5.1, 45], [5, 45]]])[0].at(-1)![0]).toBeCloseTo(5.1, 2);
  const parts = roadsOnce([[[5, 45], [5.3, 45]], [[5, 45], [5.05, 45.05], [5.1, 45], [5.2, 45], [5.25, 45.05], [5.3, 45]]]);
  expect(parts).toHaveLength(3);
});

test('lines that share no road stay whole', () => {
  const [one, two] = roadsOnce([[[5, 45], [5.1, 45]], [[5, 45.01], [5.1, 45.01]]]);
  expect([one[0], one.at(-1), two[0], two.at(-1)]).toEqual([[5, 45], [5.1, 45], [5, 45.01], [5.1, 45.01]]);
  expect(roadsOnce([])).toEqual([]);
});
