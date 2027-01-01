import type { Fact } from '../ui/Facts.tsx';
import type { Slide } from '../ui/Viewer.tsx';
import { shortDay } from '../words/days.ts';
import { count, hoursMinutes, km } from '../words/format.ts';
import { clock, skySign, temperatures } from '../words/weather.ts';
import type { DayShown, TripShown } from './types.ts';

/** How a trip is written and measured: pure, so unit-tested. Hours are the trip's own, not the browser's. */

/** The trip in numbers; what there is none of is left out. */
export function totalsOf(trip: TripShown): Fact[] {
  const { days, distanceMeters, elevationGainMeters, newTownCount, newSummitCount } = trip;
  return [
    { number: count(days.length), text: days.length === 1 ? 'day' : 'days' },
    ...(distanceMeters > 0 ? [{ number: km(distanceMeters), text: 'distance' }] : []),
    ...(elevationGainMeters > 0 ? [{ number: `${count(elevationGainMeters)} m`, text: 'climb' }] : []),
    ...(newTownCount > 0 ? [{ number: count(newTownCount), text: newTownCount === 1 ? 'new town' : 'new towns' }] : []),
    ...(newSummitCount > 0 ? [{ number: count(newSummitCount), text: newSummitCount === 1 ? 'new summit' : 'new summits' }] : []),
  ];
}

export function numbersOf(day: DayShown): Fact[] {
  if (day.activities.length === 0) return [];
  return [
    ...(day.distanceMeters > 0 ? [{ number: km(day.distanceMeters), text: 'distance' }] : []),
    { number: hoursMinutes(day.durationSeconds), text: 'time' },
    ...(day.elevationGainMeters > 0 ? [{ number: `${count(day.elevationGainMeters)} m`, text: 'climb' }] : []),
  ];
}

/** What a day is called: one without a name of any kind is a quiet one. */
export const titleOf = (day: DayShown): string => day.title ?? 'A day without an activity';

/** `Fri 1 May · 09:10 to 17:32 · ☀️ 12°`; without the times where they are not told. */
export function aboutDay(day: DayShown, timeZone: string | undefined): string {
  const parts = [shortDay(day.day)];
  const times = day.activities.flatMap(({ startedAt, durationSeconds }) => (startedAt === undefined ? [] : [{ startedAt, endsAt: Date.parse(startedAt) + durationSeconds * 1000 }]));
  if (timeZone !== undefined && times.length > 0) {
    parts.push(`${clock(times[0].startedAt, timeZone)} to ${clock(new Date(Math.max(...times.map((t) => t.endsAt))).toISOString(), timeZone)}`);
  }
  if (day.weather !== null) {
    const { sky, daylight, temperatureCelsius, lowestCelsius, highestCelsius } = day.weather;
    parts.push(`${skySign(sky, daylight)} ${temperatures(temperatureCelsius, lowestCelsius, highestCelsius)}`);
  }
  return parts.join(' · ');
}

/** `First time on Kettle Hill, 1 345 m`, `First time over Fog Pass` */
export function firstSummits(day: DayShown): string[] {
  return day.summits.filter((s) => s.isFirst).map((s) => `First time ${s.isPass ? 'over' : 'on'} ${s.name}${s.elevationMeters === null ? '' : `, ${count(s.elevationMeters)} m`}`);
}

const NAMED = 8;
/** The new towns of a day: the first few by name, and how many more there are. */
export function firstTowns(day: DayShown): { text: string; more: string[] } | null {
  const names = day.towns.filter((t) => t.isFirst).map((t) => t.name);
  if (names.length === 0) return null;
  // one or two more are named as well, instead of being counted
  const shown = names.length <= NAMED + 2 ? names.length : NAMED;
  return { text: `${names.length === 1 ? 'New town' : `${count(names.length)} new towns`}: ${names.slice(0, shown).join(', ')}`, more: names.slice(shown) };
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

/** `Day 2, Sat 2 May at 09:12`, or the day only. */
export const slidesOf = ({ days, timeZone }: TripShown, ids: string[]): Slide[] =>
  days.flatMap((day) =>
    day.photos.filter((p) => ids.includes(p.id)).map((photo) => ({ photo, about: `Day ${day.number}, ${shortDay(day.day)}${photo.takenAt === undefined || timeZone === undefined ? '' : ` at ${clock(photo.takenAt, timeZone)}`}` })),
  );
