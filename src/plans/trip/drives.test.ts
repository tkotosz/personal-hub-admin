import { encoded } from '@tkotosz/adventure-kit/map';
import { expect, test } from 'vitest';
import type { PlanDrive } from '../api.ts';
import { directionsAddress, lineOfDrive, stopsOf, stopsText } from './drives.ts';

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
