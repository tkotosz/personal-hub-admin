import type { Coordinate } from './types.ts';

/** From so many degrees apart, points do not fit on the side of the globe that is seen. */
const WIDE = 120;

/**
 * Where the globe turns to for points that lie around it: to the side with most of them. Null when they fit in sight. The
 * middle of the box around them could be an ocean, with half of them behind the globe.
 */
export function sideOf(points: Coordinate[]): Coordinate | null {
  const longitudes = points.map(([longitude]) => longitude);
  // not Math.max(...longitudes): there can be more points than a call takes
  const [west, east] = longitudes.reduce(([low, high], l) => [Math.min(low, l), Math.max(high, l)], [Infinity, -Infinity]);
  if (east - west < WIDE) return null;
  const rad = Math.PI / 180;
  const [x, y, z] = points.reduce(
    ([x, y, z], [longitude, latitude]) => [
      x + Math.cos(latitude * rad) * Math.cos(longitude * rad),
      y + Math.cos(latitude * rad) * Math.sin(longitude * rad),
      z + Math.sin(latitude * rad),
    ],
    [0, 0, 0],
  );
  return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}

/** Whether a place is on the side of the globe that is seen when it is turned to `center`; near its edge nothing can be read. */
export function isInSight(center: Coordinate, [longitude, latitude]: Coordinate): boolean {
  const rad = Math.PI / 180;
  const [from, to] = [center[1] * rad, latitude * rad];
  return Math.sin(from) * Math.sin(to) + Math.cos(from) * Math.cos(to) * Math.cos((longitude - center[0]) * rad) > 0.2;
}
