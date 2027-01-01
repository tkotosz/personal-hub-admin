import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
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

/** Along the roads, or straight from stop to stop when nobody looked them up. */
export const lineOfDrive = ({ line, stops }: PlanDrive): Coordinate[] => (line === '' ? stops.map(({ latitude, longitude }): Coordinate => [longitude, latitude]) : decoded(line));

/** Where the drives stop, each place once: the way home ends where the one to the start began. */
export const stopsOf = (drives: PlanDrive[]): PlanStop[] =>
  drives.flatMap(({ stops }) => stops).filter((stop, i, all) => all.findIndex((other) => placeOf(other) === placeOf(stop)) === i);

const DEGREE = 111_195;
/** Two lines nearer to each other than this go along the same road, in meters. */
const SAME_ROAD = 45;
/** How far apart the places are that are compared. */
const STEP = 40;
/** A bend is not the same road again: only what comes this much later on a line is. */
const LATER = 600;

/** A place about every `STEP` of a line, its corners included. */
function inSteps(line: Coordinate[]): { at: Coordinate; along: number }[] {
  let along = 0;
  return line.flatMap((to, i) => {
    if (i === 0) return [{ at: to, along }];
    const from = line[i - 1];
    const length = Math.hypot((to[0] - from[0]) * Math.cos((to[1] * Math.PI) / 180), to[1] - from[1]) * DEGREE;
    const parts = Math.max(1, Math.ceil(length / STEP));
    const places = Array.from({ length: parts }, (_, k) => {
      const share = (k + 1) / parts;
      return { at: [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share] as Coordinate, along: along + length * share };
    });
    along += length;
    return places;
  });
}

/**
 * The lines with each road once: the way home often goes along the one to the start, and two dashed lines over each other are a full
 * one. A part that leaves the road and comes back begins and ends on it.
 */
export function roadsOnce(lines: Coordinate[][]): Coordinate[][] {
  /** The places that are drawn, by the field of the map they are in. */
  const drawn = new Map<string, { at: Coordinate; line: number; along: number }[]>();
  const wide = Math.cos(((lines.flat()[0]?.[1] ?? 0) * Math.PI) / 180) * DEGREE;
  const fieldOf = ([longitude, latitude]: Coordinate) => [Math.floor((longitude * wide) / SAME_ROAD), Math.floor((latitude * DEGREE) / SAME_ROAD)];
  return lines.flatMap((line, number) => {
    const places = inSteps(line).map(({ at, along }) => {
      const [x, y] = fieldOf(at);
      const beside = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].flatMap((dy) => drawn.get(`${x + dx} ${y + dy}`) ?? []));
      const isAgain = beside.some((other) => (other.line !== number || along - other.along > LATER) && Math.hypot((other.at[0] - at[0]) * wide, (other.at[1] - at[1]) * DEGREE) < SAME_ROAD);
      if (!isAgain) drawn.set(`${x} ${y}`, [...(drawn.get(`${x} ${y}`) ?? []), { at, line: number, along }]);
      return { at, isAgain };
    });
    const parts: Coordinate[][] = [];
    places.forEach(({ at, isAgain }, i) => {
      if (isAgain) {
        if (i > 0 && !places[i - 1].isAgain) parts.at(-1)!.push(at);
      } else if (i > 0 && !places[i - 1].isAgain) parts.at(-1)!.push(at);
      else parts.push(i > 0 ? [places[i - 1].at, at] : [at]);
    });
    return parts.filter((part) => part.length > 1);
  });
}
