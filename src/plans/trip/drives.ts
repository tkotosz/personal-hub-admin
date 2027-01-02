import type { Coordinate } from '@tkotosz/adventure-kit/map';
import type { PlanDrive, PlanStop } from '../api.ts';

/** The ways by car around a day: pure, so unit-tested. */

const placeOf = ({ latitude, longitude }: PlanStop): string => `${latitude},${longitude}`;

/** `The mill → Copperton → Quince` */
export const stopsText = ({ stops }: PlanDrive): string => stops.map(({ name }) => name).join(' → ');

/** The way through all its stops in Google Maps (https://developers.google.com/maps/documentation/urls). */
export function directionsAddress({ stops }: PlanDrive): string {
  const [origin, ...rest] = stops.map(placeOf);
  const waypoints = rest.slice(0, -1).join('|');
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin, destination: rest.at(-1)!, ...(waypoints !== '' && { waypoints }), travelmode: 'driving' })}`;
}

/** Where the drives stop, each place once: the way home ends where the one to the start began. */
export const stopsOf = (drives: PlanDrive[]): PlanStop[] =>
  drives.flatMap(({ stops }) => stops).filter((stop, i, all) => all.findIndex((other) => placeOf(other) === placeOf(stop)) === i);

/** A leg between two stops, drawn as a curve. `isBack`: on a way back. `turn`: of its arrow in the middle, in degrees from the east, clockwise. */
export type Leg = { line: Coordinate[]; isBack: boolean; middle: Coordinate; turn: number };

/** How far a curve bends off the straight line, as a share of it; above 0 to the left. The first one is taken unless another one is in nobody's way. */
const BENDS = [0.18, -0.18, 0.34, -0.34];
const PIECES = 40;
/** Of the hike, for the question what crosses it. */
const CORNERS = 150;

/** Where the trip begins: where its first drive does. */
export const homeOf = (days: { drives: PlanDrive[] }[]): PlanStop | null => days.flatMap(({ drives }) => drives)[0]?.stops[0] ?? null;
/** Whether a drive of a day is a way back: it ends at home or where the first one of the day began, and began elsewhere. */
export function isBack(drives: PlanDrive[], index: number, home: PlanStop | null): boolean {
  const [begin, end] = [placeOf(drives[index].stops[0]), placeOf(drives[index].stops.at(-1)!)];
  return begin !== end && [home, drives[0].stops[0]].some((one) => one !== null && placeOf(one) === end);
}

function curve(from: PlanStop, to: PlanStop, bend: number): Omit<Leg, 'isBack'> {
  // a degree of longitude is shorter than one of latitude
  const wide = Math.cos((((from.latitude + to.latitude) / 2) * Math.PI) / 180);
  const [east, north] = [(to.longitude - from.longitude) * wide, to.latitude - from.latitude];
  /** Pulls the curve to twice as far as it gets. */
  const pull = [from.longitude + (east / 2 - north * 2 * bend) / wide, from.latitude + north / 2 + east * 2 * bend];
  const at = (share: number): Coordinate => {
    const [a, b, c] = [(1 - share) ** 2, 2 * share * (1 - share), share ** 2];
    return [a * from.longitude + b * pull[0] + c * to.longitude, a * from.latitude + b * pull[1] + c * to.latitude];
  };
  return { line: Array.from({ length: PIECES + 1 }, (_, i) => at(i / PIECES)), middle: at(0.5), turn: (Math.atan2(-north, east) * 180) / Math.PI };
}

/** On which side of the line from a to b a place is. */
const sideOf = ([ax, ay]: Coordinate, [bx, by]: Coordinate, [x, y]: Coordinate): number => Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
function crossings(one: Coordinate[], other: Coordinate[]): number {
  let count = 0;
  for (let i = 1; i < one.length; i++) {
    for (let j = 1; j < other.length; j++) {
      const [a, b, c, d] = [one[i - 1], one[i], other[j - 1], other[j]];
      if (sideOf(a, b, c) * sideOf(a, b, d) < 0 && sideOf(c, d, a) * sideOf(c, d, b) < 0) count++;
    }
  }
  return count;
}

/**
 * The legs of all drives as curves: they say from where to where, and the link to Google Maps knows the roads. Each bends to the side
 * where it crosses the hike and the legs before it the least, and never lies on one of them.
 */
export function legsOf(drives: PlanDrive[], hike: Coordinate[], home: PlanStop | null): Leg[] {
  const step = Math.max(1, Math.floor(hike.length / CORNERS));
  const corners = hike.filter((_, i) => i % step === 0);
  const legs: Leg[] = [];
  drives.forEach((drive, index) => {
    drive.stops.slice(1).forEach((to, i) => {
      const from = drive.stops[i];
      if (placeOf(from) === placeOf(to)) return;
      const all = BENDS.map((bend) => curve(from, to, bend));
      const isTaken = ({ middle }: { middle: Coordinate }) => legs.some((leg) => Math.hypot(leg.middle[0] - middle[0], leg.middle[1] - middle[1]) < 1e-6);
      const free = all.filter((one) => !isTaken(one));
      const inTheWay = (free.length > 0 ? free : all).map((one) => ({ one, count: [corners, ...legs.map(({ line }) => line)].reduce((sum, line) => sum + crossings(one.line, line), 0) }));
      const least = Math.min(...inTheWay.map(({ count }) => count));
      legs.push({ ...inTheWay.find(({ count }) => count === least)!.one, isBack: isBack(drives, index, home) });
    });
  });
  return legs;
}
