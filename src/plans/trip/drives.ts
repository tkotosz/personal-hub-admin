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
