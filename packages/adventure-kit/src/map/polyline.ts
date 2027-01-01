import type { Coordinate } from './types.ts';

/**
 * Lines in Google's polyline algorithm, their places as MapLibre takes them: longitude first. With five decimals, and with four
 * (about 11 meters) for what is only seen from far. Two functions each, not a second argument: `lines.map(decoded)` would give
 * it the place in the list.
 */
export const decoded = (line: string): Coordinate[] => read(line, 1e5);
export const decoded4 = (line: string): Coordinate[] => read(line, 1e4);
export const encoded = (places: Coordinate[]): string => write(places, 1e5);
export const encoded4 = (places: Coordinate[]): string => write(places, 1e4);

function read(line: string, unit: number): Coordinate[] {
  const places: Coordinate[] = [];
  let at = 0;
  const next = () => {
    let value = 0;
    let shift = 0;
    let bits: number;
    do {
      bits = line.charCodeAt(at++) - 63;
      value |= (bits & 0x1f) << shift;
      shift += 5;
    } while (bits >= 0x20);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  let latitude = 0;
  let longitude = 0;
  while (at < line.length) {
    latitude += next();
    longitude += next();
    places.push([longitude / unit, latitude / unit]);
  }
  return places;
}

function write(places: Coordinate[], unit: number): string {
  let text = '';
  const add = (difference: number) => {
    let value = difference < 0 ? ~(difference << 1) : difference << 1;
    while (value >= 0x20) {
      text += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
      value >>= 5;
    }
    text += String.fromCharCode(value + 63);
  };
  // the differences of the rounded places: those of the places themselves would add up their rounding
  let [latitude, longitude] = [0, 0];
  for (const place of places) {
    const [east, north] = [Math.round(place[0] * unit), Math.round(place[1] * unit)];
    add(north - latitude);
    add(east - longitude);
    [latitude, longitude] = [north, east];
  }
  return text;
}
