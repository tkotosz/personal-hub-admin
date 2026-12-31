import { expect, it } from 'vitest';
import { decoded, decoded4, encoded, encoded4 } from './polyline.ts';
import type { Coordinate } from './types.ts';

const EXAMPLE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
const PLACES: Coordinate[] = [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]];

it('reads the example of the format, longitude first', () => {
  expect(decoded(EXAMPLE)).toEqual(PLACES);
  expect(decoded('')).toEqual([]);
});

it('writes it, too', () => {
  expect(encoded(PLACES)).toBe(EXAMPLE);
  expect(encoded([])).toBe('');
});

it('writes a long line without adding up what is rounded', () => {
  const places = Array.from({ length: 1000 }, (_, i): Coordinate => [179.9 - i * 0.000014, -89.9 + i * 0.000016]);
  decoded(encoded(places)).forEach(([east, north], i) => {
    expect(Math.abs(east - places[i][0])).toBeLessThan(0.0000051);
    expect(Math.abs(north - places[i][1])).toBeLessThan(0.0000051);
  });
});

it('reads and writes four decimals as well, in a list too', () => {
  const places: Coordinate[] = [[5.1234, 45.5], [5.1239, 45.4999]];
  expect([encoded4(places), encoded4(places)].map(decoded4)).toEqual([places, places]);
  expect(encoded4([[5.12341, 45.50001], [5.12388, 45.49989]])).toBe(encoded4(places));
});
