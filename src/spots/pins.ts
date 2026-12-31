import { decoded } from '../activities/polyline.ts';
import type { Coordinate, Pin } from '../map/types.ts';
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
