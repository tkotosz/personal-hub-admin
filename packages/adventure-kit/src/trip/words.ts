import type { Fact } from '../ui/Facts.tsx';
import type { Slide } from '../ui/Viewer.tsx';
import { kilometers } from '../words/adventures.ts';
import { shortDay } from '../words/days.ts';
import { count, hoursMinutes, km } from '../words/format.ts';
import { clock, dayAt, skySign, temperatures, windOfDay } from '../words/weather.ts';
import type { DayShown, TripShown } from './types.ts';
import { isOneDay } from './way.ts';

/** How a trip is written and measured: pure, so unit-tested. Hours are the trip's own, not the browser's. */

/** How far up it went, and beside it how far down, as far as that is known. */
function upAndDown({ elevationGainMeters, elevationLossMeters }: Pick<DayShown, 'elevationGainMeters' | 'elevationLossMeters'>): Fact[] {
  const [climb, loss] = [elevationGainMeters, Math.round(elevationLossMeters ?? 0)];
  if (climb > 0 && loss > 0) return [{ number: `${count(climb)} m`, text: 'up and down', down: `${count(loss)} m` }];
  if (climb > 0) return [{ number: `${count(climb)} m`, text: 'climb' }];
  return loss > 0 ? [{ number: `${count(loss)} m`, text: 'down' }] : [];
}

function reached(days: DayShown[]): Fact[] {
  // a day often starts where the one before ended
  const towns = new Set(days.flatMap((d) => d.towns.map((t) => t.name))).size;
  const summits = new Set(days.flatMap((d) => d.summits.map((s) => `${s.name} ${s.latitude} ${s.longitude}`))).size;
  return [
    ...(towns > 0 ? [{ number: count(towns), text: towns === 1 ? 'town' : 'towns' }] : []),
    ...(summits > 0 ? [{ number: count(summits), text: summits === 1 ? 'summit' : 'summits' }] : []),
  ];
}

/** The trip in numbers; what there is none of is left out. */
export function totalsOf(trip: TripShown): Fact[] {
  const { days, distanceMeters } = trip;
  return [
    { number: count(days.length), text: days.length === 1 ? 'day' : 'days' },
    ...(distanceMeters > 0 ? [{ number: km(distanceMeters), text: 'distance' }] : []),
    ...upAndDown(trip),
    ...reached(days),
  ];
}

/** The same of a trip of one day: how far and how long it was on their own, `187 km` and `9h 20m riding`. */
export function numbersOfOneDay({ days: [day] }: TripShown): { far: string | null; long: string | null; facts: Fact[] } {
  const isByBike = day.activities.every((a) => /cycling|biking/.test(a.sport));
  return {
    far: day.distanceMeters > 0 ? km(day.distanceMeters) : null,
    long: day.durationSeconds > 0 ? `${hoursMinutes(day.durationSeconds)} ${isByBike ? 'riding' : 'moving'}` : null,
    facts: [...upAndDown(day), ...reached([day])],
  };
}

/** How far along a way of `all` meters: `38 km`, and on a shorter way than 100 km `3.8 km`, as its length is written. */
export const farOn = (all: number, meters: number): string => (all < 100_000 ? km(meters) : kilometers(meters));

export function numbersOf(day: DayShown): Fact[] {
  if (day.activities.length === 0) return [];
  return [
    ...(day.distanceMeters > 0 ? [{ number: km(day.distanceMeters), text: 'distance' }] : []),
    { number: hoursMinutes(day.durationSeconds), text: 'time' },
    ...upAndDown(day),
  ];
}

/** What a day is called: one without a name of any kind is a quiet one. */
export const titleOf = (day: DayShown): string => day.title ?? 'A day without an activity';

/** `Fri 1 May · 09:10 to 17:32 · ☀️ 12° · 💨 13 km/h NW`; without the times where they are not told. */
export function aboutDay(day: DayShown, timeZone: string | undefined): string {
  const parts = [shortDay(day.day)];
  const times = day.activities.flatMap(({ startedAt, durationSeconds }) => (startedAt === undefined ? [] : [{ startedAt, endsAt: Date.parse(startedAt) + durationSeconds * 1000 }]));
  if (timeZone !== undefined && times.length > 0) {
    parts.push(`${clock(times[0].startedAt, timeZone)} to ${clock(new Date(Math.max(...times.map((t) => t.endsAt))).toISOString(), timeZone)}`);
  }
  return [...parts, ...weatherOf(day)].join(' · ');
}

/** `☀️ 12°` and `💨 13 km/h NW`; nothing where the weather is not known. */
export function weatherOf({ weather }: DayShown): string[] {
  if (weather === null) return [];
  const { sky, daylight, temperatureCelsius, lowestCelsius, highestCelsius, wind } = weather;
  return [`${skySign(sky, daylight)} ${temperatures(temperatureCelsius, lowestCelsius, highestCelsius)}`, windOfDay(wind)];
}

/** `Kettle Hill 1 345 m`, or the name alone. */
export const summitsOf = (day: DayShown): string[] => day.summits.map((s) => (s.elevationMeters === null ? s.name : `${s.name} ${count(s.elevationMeters)} m`));

const NAMED = 12;
/** The first few of a long list, and the rest of it. */
export function firstFew(names: string[]): { shown: string[]; more: string[] } {
  // one or two more are named as well, instead of being counted
  const shown = names.length <= NAMED + 2 ? names.length : NAMED;
  return { shown: names.slice(0, shown), more: names.slice(shown) };
}

/** The lowest and highest place of the whole trip; at least 200 meters apart, so that a flat trip looks flat. */
export function rangeOf(days: DayShown[]): { lowest: number; highest: number } {
  const all = days.flatMap((d) => d.activities.flatMap((a) => a.heights));
  if (all.length === 0) return { lowest: 0, highest: 200 };
  const lowest = all.reduce((a, b) => Math.min(a, b));
  return { lowest, highest: Math.max(lowest + 200, all.reduce((a, b) => Math.max(a, b))) };
}

/**
 * The heights of a day as a filled shape in a box of 100 by 100, its activities one after the other, each as wide as it was
 * long. Null when none is known.
 */
export function profileOf(day: DayShown, { lowest, highest }: { lowest: number; highest: number }): string | null {
  const known = day.activities.filter((a) => a.heights.length > 1);
  const all = known.reduce((sum, a) => sum + Math.max(a.distanceMeters, 1), 0);
  if (all === 0) return null;
  let before = 0;
  const points = known.flatMap((a) => {
    const [start, width] = [(before / all) * 100, (Math.max(a.distanceMeters, 1) / all) * 100];
    before += Math.max(a.distanceMeters, 1);
    // the lowest place still has some ground under it
    return a.heights.map((h, i) => `L${(start + (i / (a.heights.length - 1)) * width).toFixed(1)} ${(88 - ((h - lowest) / (highest - lowest)) * 84).toFixed(1)}`);
  });
  return `M0 100${points.join('')}L100 100Z`;
}

/** `Day 2, Sat 2 May at 09:12`, or the day only. The one day of a trip has no number, and a photo of it taken after midnight has the day it was then. */
export function slidesOf(trip: TripShown, ids: string[]): Slide[] {
  const { days, timeZone } = trip;
  const isOne = isOneDay(trip);
  return days.flatMap((day) =>
    day.photos.filter((p) => ids.includes(p.id)).map((photo) => {
      const when = photo.takenAt === undefined || timeZone === undefined ? shortDay(day.day) : `${shortDay(dayAt(new Date(photo.takenAt), timeZone))} at ${clock(photo.takenAt, timeZone)}`;
      return { photo, about: isOne ? when : `Day ${day.number}, ${when}`, among: isOne ? 'the day' : `day ${day.number}`, isMain: photo.id === day.mainPhotoId };
    }),
  );
}
