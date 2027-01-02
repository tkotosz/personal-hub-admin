import { decoded } from '../map/polyline.ts';
import type { Coordinate, PhotoOnMap } from '../map/types.ts';
import { locatedOf, type PhotoShown, type Pictures } from '../ui/pictures.tsx';
import type { DayShown, TripShown } from './types.ts';

/** A day as the map draws it. */
export type DayOnMap = {
  number: number;
  isRest: boolean;
  lines: Coordinate[][];
  /** Where its number is; null when nothing says where the day was. */
  at: Coordinate | null;
  summits: { name: string; height: number | null; at: Coordinate }[];
  photos: PhotoOnMap[];
};

const known = new WeakMap<DayShown['activities'], Coordinate[][]>();
function linesOf({ activities }: DayShown): Coordinate[][] {
  const lines = known.get(activities) ?? activities.flatMap((a) => a.route.map(decoded)).filter((line) => line.length > 1);
  known.set(activities, lines);
  return lines;
}

/**
 * The days on the map. A day without a route has its number where its first photo was taken, else where the day before ended,
 * else where the next one starts.
 */
export function daysOnMap(trip: TripShown, pictures: Pictures<PhotoShown>): DayOnMap[] {
  const days = trip.days.map((d): DayOnMap => {
    const lines = linesOf(d);
    const photos = locatedOf(d.photos, pictures);
    return {
      number: d.number,
      isRest: d.activities.length === 0,
      lines,
      at: lines[0]?.[0] ?? photos[0]?.at ?? null,
      summits: d.summits.map((s) => ({ name: s.name, height: s.elevationMeters, at: [s.longitude, s.latitude] })),
      photos,
    };
  });
  return days.map((d, i) => {
    if (d.at !== null) return d;
    const before = days.slice(0, i).findLast((other) => other.at !== null);
    return { ...d, at: before?.lines.at(-1)?.at(-1) ?? before?.at ?? days.slice(i).find((other) => other.at !== null)?.at ?? null };
  });
}

/** The places a day is made of, to show it whole. */
export const placesOf = (day: DayOnMap): Coordinate[] => {
  const all = [...day.lines.flat(), ...day.summits.map((s) => s.at), ...(day.lines.length === 0 ? day.photos.map((p) => p.at) : [])];
  return all.length === 0 && day.at !== null ? [day.at] : all;
};
