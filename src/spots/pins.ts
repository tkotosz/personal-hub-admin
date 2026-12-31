import { decoded } from '../activities/polyline.ts';
import type { Coordinate, Focus, Pin } from '../map/types.ts';
import type { Spot, SpotRoute } from './api.ts';
import { KINDS } from './kinds.ts';

/** The decoded lines: a filter only hides some, so a long one is not decoded again. */
const known = new WeakMap<SpotRoute, Coordinate[][]>();
function linesOf(route: SpotRoute): Coordinate[][] {
  const lines = known.get(route) ?? route.lines.map(decoded);
  known.set(route, lines);
  return lines;
}

/** The spots as the map takes them. */
export const pinsOf = (spots: Spot[]): Pin[] =>
  spots.map(({ id, name, kind, latitude, longitude, been, route }) => ({
    id, name, latitude, longitude, color: KINDS[kind].color, sign: KINDS[kind].sign, isDone: been, route: route && { isExact: route.isExact, lines: linesOf(route) },
  }));

/** One place alone is shown with what is around it. */
const CLOSEST = 10;

/** The map goes to these, with the whole of their routes; null when there are none. */
export function focusOn(key: string, spots: Spot[]): Focus | null {
  const points = spots.flatMap(({ longitude, latitude, route }): Coordinate[] => [[longitude, latitude], ...(route === null ? [] : linesOf(route).flat())]);
  return points.length === 0 ? null : { key, points, maxZoom: CLOSEST };
}
