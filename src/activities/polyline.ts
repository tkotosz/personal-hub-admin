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
