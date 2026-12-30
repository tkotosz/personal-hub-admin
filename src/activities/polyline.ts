import type { Coordinate } from './trackMap.ts';

/** The places of an encoded line (Google's polyline algorithm, five decimals), as MapLibre takes them: longitude first. */
export function decoded(line: string): Coordinate[] {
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
    places.push([longitude / 1e5, latitude / 1e5]);
  }
  return places;
}

/** A line in the same format, from places longitude first. */
export function encoded(places: Coordinate[]): string {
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
    const [east, north] = [Math.round(place[0] * 1e5), Math.round(place[1] * 1e5)];
    add(north - latitude);
    add(east - longitude);
    [latitude, longitude] = [north, east];
  }
  return text;
}
