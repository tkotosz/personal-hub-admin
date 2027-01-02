import { decoded } from '../map/polyline.ts';
import type { Coordinate } from '../map/types.ts';
import type { PhotoShown } from '../ui/pictures.tsx';
import type { ActivityShown, DayShown, TripShown } from './types.ts';

/** The way of a trip of one day, and the day by the clock: pure, so unit-tested. Places on the way are meters from its start. */

/** One that goes on has no last day yet, also while only its first day is known. */
export const isOneDay = ({ from, to, days }: TripShown): boolean => from === to && days.length === 1;

/** An activity with a distance, and where it starts on the way of the day. */
type Part = { startsAt: number; meters: number; heights: number[]; lines: Coordinate[][] };
export type Way = { parts: Part[]; meters: number; lowest: number; highest: number };

/** The day's activities one after the other, each as wide as it was long. Null when no height is known. */
export function wayOf({ activities }: DayShown): Way | null {
  let meters = 0;
  const parts = activities.filter((a) => a.distanceMeters > 0).map((a): Part => {
    const startsAt = meters;
    meters += a.distanceMeters;
    return { startsAt, meters: a.distanceMeters, heights: a.heights.length > 1 ? a.heights : [], lines: a.route.map(decoded) };
  });
  const all = parts.flatMap((p) => p.heights);
  if (all.length === 0) return null;
  const lowest = Math.min(...all);
  // a flat day looks flat
  return { parts, meters, lowest, highest: Math.max(lowest + 200, ...all) };
}

const partAt = ({ parts }: Way, meters: number): Part => parts.findLast((p) => p.startsAt <= meters) ?? parts[0];
const within = (share: number): number => Math.min(1, Math.max(0, share));
const between = (a: number, b: number, share: number): number => a + (b - a) * share;

/** Null where the heights of that activity are not known. */
export function heightAt(way: Way, meters: number): number | null {
  const { heights, startsAt, meters: long } = partAt(way, meters);
  if (heights.length === 0) return null;
  const at = within((meters - startsAt) / long) * (heights.length - 1);
  return between(heights[Math.floor(at)], heights[Math.ceil(at)], at % 1);
}

/** Whether the first `meters` of the way are lower than that, as far as their heights are known. */
export const staysBelow = ({ parts }: Way, height: number, meters: number): boolean =>
  parts.every((p) => p.heights.every((h, i) => h < height || p.startsAt + (i / (p.heights.length - 1)) * p.meters > meters));

const RADIANS = Math.PI / 180;
/** In degrees of latitude: only to compare the parts of one line. */
const apart = ([x, y]: Coordinate, [toX, toY]: Coordinate): number => Math.hypot((toX - x) * Math.cos(((y + toY) / 2) * RADIANS), toY - y);
const lengths = new WeakMap<Part, number>();
function lengthOf(part: Part): number {
  const known = lengths.get(part) ?? part.lines.reduce((all, line) => all + line.reduce((sum, at, i) => (i === 0 ? 0 : sum + apart(line[i - 1], at)), 0), 0);
  lengths.set(part, known);
  return known;
}

/** Where on the map that is: as far along the line of the activity as along the activity itself. Null without a line. */
export function placeAt(way: Way, meters: number): Coordinate | null {
  const part = partAt(way, meters);
  let left = within((meters - part.startsAt) / part.meters) * lengthOf(part);
  for (const line of part.lines) {
    for (let i = 1; i < line.length; i++) {
      const long = apart(line[i - 1], line[i]);
      if (long >= left && long > 0) return [between(line[i - 1][0], line[i][0], left / long), between(line[i - 1][1], line[i][1], left / long)];
      left -= long;
    }
  }
  return part.lines.at(-1)?.at(-1) ?? null;
}

export type Top = { meters: number; height: number; name: string | null };
/** A summit is the top of the way only when it is about as high: else a higher road would be called by it. */
const AS_HIGH = 100;

/** The highest place of the way, by the name and the height of the highest summit when that is where it was. */
export function topOf(way: Way, summits: DayShown['summits']): Top {
  let top: Top = { meters: 0, height: -Infinity, name: null };
  for (const { startsAt, meters, heights } of way.parts) {
    heights.forEach((height, i) => {
      if (height > top.height) top = { meters: startsAt + (i / (heights.length - 1)) * meters, height, name: null };
    });
  }
  const highest = summits.reduce<{ name: string; height: number } | null>((best, { name, elevationMeters: height }) => (height !== null && height > (best?.height ?? -Infinity) ? { name, height } : best), null);
  return highest !== null && Math.abs(highest.height - top.height) <= AS_HIGH ? { ...top, ...highest } : top;
}

/** Whether the way ends on its top. */
export const endsOnTop = (way: Way, top: Top): boolean => top.meters >= 0.98 * way.meters;

/** Pictures under the way closer than this many pixels are one. */
const APART = 36;
/** Their middle is this far from the edges of the page at least. */
const EDGE = 26;
export type Group = { left: number; meters: number; photos: PhotoShown[] };

/**
 * The photos of which it is known where on the way they were taken, as they have room in `width` pixels. None is beyond the edges. Several
 * that are one stand where the highest of them was taken: on a phone a climb at the end is as narrow as one picture, and this is its top.
 */
export function grouped(photos: PhotoShown[], way: Way, width: number): Group[] {
  if (width === 0) return [];
  const groups: Group[] = [];
  const leftOf = (meters: number) => Math.min(width - EDGE, Math.max(EDGE, (meters / way.meters) * width));
  const placed = photos.flatMap((photo) => (photo.alongMeters == null ? [] : [{ photo, meters: photo.alongMeters }])).sort((a, b) => a.meters - b.meters);
  for (const { photo, meters } of placed) {
    const left = leftOf(meters);
    const last = groups.at(-1);
    if (last === undefined || left - last.left >= APART) groups.push({ left, meters, photos: [photo] });
    else {
      last.photos.push(photo);
      if ((heightAt(way, meters) ?? -Infinity) > (heightAt(way, last.meters) ?? -Infinity)) last.meters = meters;
    }
  }
  // each goes to its place as far as the next one leaves room
  groups.reduceRight((next, group) => (group.left = Math.min(leftOf(group.meters), next - APART)), Infinity);
  return groups;
}

/** What happened on the day. `at` is null where no times are told. */
export type Moment =
  | { what: 'start'; at: string | null; activity: ActivityShown }
  | { what: 'photos'; at: string | null; photos: PhotoShown[] }
  | { what: 'end'; at: string };

/** Photos taken within this time of the first one are one moment. */
const MOMENT_MS = 30 * 60_000;
/** Of what happened in the same minute. */
const ORDER = { start: 0, end: 1, photos: 2 };
const timeOf = ({ at }: { at: string | null }): number => Date.parse(at ?? '');

/**
 * The day in the order of time: when its activities set off, when the last one ended, and the photos in between. An end that is not
 * known is not told: the activity's own time has no breaks in it. Without times the photos are all together.
 */
export function momentsOf({ activities, photos }: DayShown, timeZone: string | undefined): Moment[] {
  if (timeZone === undefined || activities.some((a) => a.startedAt === undefined)) {
    // one activity is the day itself
    const named = activities.length > 1 ? activities : [];
    return [...named.map((activity): Moment => ({ what: 'start', at: null, activity })), ...together(photos)];
  }
  const starts = activities.map((activity) => ({ what: 'start' as const, at: activity.startedAt!, activity })).sort((a, b) => timeOf(a) - timeOf(b));
  const ends = activities.flatMap((a) => (a.endedAt == null ? [] : [{ what: 'end' as const, at: a.endedAt }])).sort((a, b) => timeOf(a) - timeOf(b));
  const all: Moment[] = [
    ...starts,
    ...(starts.at(-1)?.activity.endedAt == null ? [] : ends.slice(-1)),
    ...photos.flatMap((photo) => (photo.takenAt === undefined ? [] : [{ what: 'photos' as const, at: photo.takenAt, photos: [photo] }])),
  ].sort((a, b) => timeOf(a) - timeOf(b) || ORDER[a.what] - ORDER[b.what]);
  const moments: Moment[] = [];
  for (const one of all) {
    const last = moments.at(-1);
    if (one.what === 'photos' && last?.what === 'photos' && timeOf(one) - timeOf(last) <= MOMENT_MS) last.photos.push(...one.photos);
    else moments.push(one);
  }
  return [...moments, ...together(photos.filter((photo) => photo.takenAt === undefined))];
}

/** Moments with one photo that follow each other share rows: which one of its run each is, from 0. Null for all others, also for one alone. */
export function sharesRow(moments: Moment[]): (number | null)[] {
  const isSingle = (m: Moment | undefined): boolean => m?.what === 'photos' && m.photos.length === 1;
  let run = -1;
  return moments.map((m, i) => {
    run = isSingle(m) ? run + 1 : -1;
    return run > 0 || (run === 0 && isSingle(moments[i + 1])) ? run : null;
  });
}
const together = (photos: PhotoShown[]): Moment[] => (photos.length === 0 ? [] : [{ what: 'photos', at: null, photos }]);
