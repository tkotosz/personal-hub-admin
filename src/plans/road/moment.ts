import { daysBetween } from '@tkotosz/adventure-kit/words';
import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import type { DayChoices, RoadDay } from './choices.ts';

/** Which day of a trip it is, at which minute, and when the sun sets: always by the clocks of the place the day is in. */

/** What the clocks of a time zone show. */
export function clocksIn(zone: string, at: Date): { day: string; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
  const of = (type: string) => parts.find((part) => part.type === type)!.value;
  return { day: `${of('year')}-${of('month')}-${of('day')}`, minute: Number(of('hour')) * 60 + Number(of('minute')) };
}

/** Minutes since the midnight a day began with, by the clocks of its zone: less than 0 before it, 1440 and more after it. */
export function minuteOf(day: string, zone: string, at: Date): number {
  const now = clocksIn(zone, at);
  return daysBetween(day, now.day) * 1440 + now.minute;
}

/** Times after midnight belong to the evening before, until 5:00 at most. */
const NIGHT_ENDS = 1440 + 300;
const PASSED_AFTER = 5;

/** The minute a day is over: midnight, or when the last of its times after midnight has passed, late as it may be. */
function endOf(day: RoadDay, late: number): number {
  const last = Math.max(...day.times.map((time) => time.at));
  return last < 1440 ? 1440 : Math.min(NIGHT_ENDS, last + late + PASSED_AFTER);
}

/**
 * The day of the trip it is, null before the first and after the last. It is the first that is not over. So a day goes on until
 * its own clocks say midnight, and where the next one is in a zone to the west, that one is there early: its minute is less than 0.
 */
export function momentIn(days: RoadDay[], tripZone: string, choices: DayChoices, at: Date): { index: number; minute: number; zone: string } | null {
  for (const [index, day] of days.entries()) {
    const zone = day.timeZone ?? tripZone;
    const minute = minuteOf(day.day, zone, at);
    if (index === 0 && minute < 0) return null;
    if (minute < endOf(day, choices[day.day]?.late ?? 0)) return { index, minute, zone };
  }
  return null;
}

/** Where the day ends: the end of its way, or of the last one before it, or else of the first after it. */
export function endPlace(days: RoadDay[], index: number): Coordinate | null {
  const nearest = [...days.slice(0, index + 1).reverse(), ...days.slice(index + 1)].find((day) => day.route !== null && day.route.line !== '');
  return nearest === undefined ? null : (decoded(nearest.route!.line).at(-1) ?? null);
}

/** Sunset in minutes of the day, by the clocks of a zone (NOAA's short formula). Null where the sun does not set or rise that day. */
export function sunset([longitude, latitude]: Coordinate, day: string, zone: string): number | null {
  const rad = Math.PI / 180;
  const turn = (2 * Math.PI * (daysBetween(`${day.slice(0, 4)}-01-01`, day) + 0.7)) / 365;
  const equation = 229.18 * (0.000075 + 0.001868 * Math.cos(turn) - 0.032077 * Math.sin(turn) - 0.014615 * Math.cos(2 * turn) - 0.040849 * Math.sin(2 * turn));
  const declination =
    0.006918 - 0.399912 * Math.cos(turn) + 0.070257 * Math.sin(turn) - 0.006758 * Math.cos(2 * turn) + 0.000907 * Math.sin(2 * turn) - 0.002697 * Math.cos(3 * turn) + 0.00148 * Math.sin(3 * turn);
  const hour = Math.acos(Math.cos(90.833 * rad) / (Math.cos(latitude * rad) * Math.cos(declination)) - Math.tan(latitude * rad) * Math.tan(declination)) / rad;
  if (Number.isNaN(hour)) return null;
  const minuteInUtc = 720 - 4 * (longitude - hour) - equation;
  return minuteOf(day, zone, new Date(Date.parse(`${day}T00:00Z`) + Math.round(minuteInUtc) * 60_000));
}
