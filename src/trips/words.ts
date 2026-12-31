import { daysBetween, shortDay } from '../ui/days.ts';
import { count, hoursMinutes, km } from '../ui/format.ts';
import { clock, skySign, temperatures } from '../weather/words.ts';
import type { DayWords, Trip, TripDay } from './api.ts';

/** How a trip is written and measured: pure, so unit-tested. Hours are the trip's own, not the browser's. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `1 to 9 May 2026`, `28 April to 3 May 2026`, `30 December 2026 to 2 January 2027`; one day alone as `1 May 2026`. */
export function spanOf(from: string, to: string): string {
  const [[year, month, date], [lastYear, lastMonth, lastDate]] = [from.split('-').map(Number), to.split('-').map(Number)];
  const last = `${lastDate} ${MONTHS[lastMonth - 1]} ${lastYear}`;
  if (from === to) return last;
  if (year !== lastYear) return `${date} ${MONTHS[month - 1]} ${year} to ${last}`;
  return month === lastMonth ? `${date} to ${last}` : `${date} ${MONTHS[month - 1]} to ${last}`;
}

export const counted = (n: number, one: string, more: string): string => `${count(n)} ${n === 1 ? one : more}`;
export const daysText = (from: string, to: string): string => counted(daysBetween(from, to) + 1, 'day', 'days');

export type Fact = { number: string; text: string };

/** The trip in numbers; what there is none of is left out. */
export function totalsOf(trip: Trip): Fact[] {
  const { days, distanceMeters, elevationGainMeters, newTownCount, newSummitCount } = trip;
  return [
    { number: count(days.length), text: days.length === 1 ? 'day' : 'days' },
    ...(distanceMeters > 0 ? [{ number: km(distanceMeters), text: 'distance' }] : []),
    ...(elevationGainMeters > 0 ? [{ number: `${count(elevationGainMeters)} m`, text: 'climb' }] : []),
    ...(newTownCount > 0 ? [{ number: count(newTownCount), text: newTownCount === 1 ? 'new town' : 'new towns' }] : []),
    ...(newSummitCount > 0 ? [{ number: count(newSummitCount), text: newSummitCount === 1 ? 'new summit' : 'new summits' }] : []),
  ];
}

export function numbersOf(day: TripDay): Fact[] {
  if (day.activities.length === 0) return [];
  return [
    ...(day.distanceMeters > 0 ? [{ number: km(day.distanceMeters), text: 'distance' }] : []),
    { number: hoursMinutes(day.durationSeconds), text: 'time' },
    ...(day.elevationGainMeters > 0 ? [{ number: `${count(day.elevationGainMeters)} m`, text: 'climb' }] : []),
  ];
}

/** What a day is called: one without a name of any kind is a quiet one. */
export const titleOf = (day: TripDay): string => day.title ?? 'A day without an activity';

/** `Fri 1 May · 09:10 to 17:32 · ☀️ 12°` */
export function aboutDay(day: TripDay, timeZone: string): string {
  const parts = [shortDay(day.day)];
  if (day.activities.length > 0) {
    const ends = day.activities.map((a) => Date.parse(a.startedAt) + a.durationSeconds * 1000);
    parts.push(`${clock(day.activities[0].startedAt, timeZone)} to ${clock(new Date(Math.max(...ends)).toISOString(), timeZone)}`);
  }
  if (day.weather !== null) {
    const { sky, daylight, temperatureCelsius, lowestCelsius, highestCelsius } = day.weather;
    parts.push(`${skySign(sky, daylight)} ${temperatures(temperatureCelsius, lowestCelsius, highestCelsius)}`);
  }
  return parts.join(' · ');
}

/** `First time on Kettle Hill, 1 345 m`, `First time over Fog Pass` */
export function firstSummits(day: TripDay): string[] {
  return day.summits.filter((s) => s.isFirst).map((s) => `First time ${s.isPass ? 'over' : 'on'} ${s.name}${s.elevationMeters === null ? '' : `, ${count(s.elevationMeters)} m`}`);
}

const NAMED = 8;
/** The new towns of a day: the first few by name, and how many more there are. */
export function firstTowns(day: TripDay): { text: string; more: string[] } | null {
  const names = day.towns.filter((t) => t.isFirst).map((t) => t.name);
  if (names.length === 0) return null;
  // one or two more are named as well, instead of being counted
  const shown = names.length <= NAMED + 2 ? names.length : NAMED;
  return { text: `${names.length === 1 ? 'New town' : `${count(names.length)} new towns`}: ${names.slice(0, shown).join(', ')}`, more: names.slice(shown) };
}

export function photosText(day: TripDay): string {
  return day.photoCount === 0 ? 'No photos of this day' : shownText(day.photos.length, day.photoCount);
}
export const shownText = (shown: number, all: number): string => `${count(shown)} of ${counted(all, 'photo', 'photos')} shown`;

/** The lowest and highest place of the whole trip; at least 200 meters apart, so that a flat trip looks flat. */
export function rangeOf(days: TripDay[]): { lowest: number; highest: number } {
  const all = days.flatMap((d) => d.activities.flatMap((a) => a.heights));
  if (all.length === 0) return { lowest: 0, highest: 200 };
  const lowest = all.reduce((a, b) => Math.min(a, b));
  return { lowest, highest: Math.max(lowest + 200, all.reduce((a, b) => Math.max(a, b))) };
}

/**
 * The heights of a day as a filled shape in a box of 100 by 100, its activities one after the other, each as wide as it was
 * long. Null when none is known.
 */
export function profileOf(day: TripDay, { lowest, highest }: { lowest: number; highest: number }): string | null {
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

/**
 * How far down the window the line is that says which day is read: a day whose top is above it. It is at `at`, and moves to the
 * bottom over the last screen, so that the last days get their turn although the page can't scroll further. Null on a page
 * that does not scroll.
 */
export function readingLine(at: number, height: number, scrolled: number, most: number): number | null {
  if (most <= 0) return null;
  const way = Math.min(height - at, most);
  return at + (height - at) * Math.max(0, Math.min(1, 1 - (most - scrolled) / way));
}

/** The trip with new words for some of its days. */
export function withDayWords(trip: Trip, words: DayWords[]): Trip {
  const byNumber = new Map(words.map((w) => [w.number, w]));
  return { ...trip, days: trip.days.map((d) => ({ ...d, ...byNumber.get(d.number) })) };
}

/** The trip with another caption under a photo: on its day and, when it is the cover, there. */
export function withCaption(trip: Trip, photoId: string, caption: string): Trip {
  const text = caption.trim() === '' ? null : caption.trim();
  return {
    ...trip,
    cover: trip.cover?.id === photoId ? { ...trip.cover, caption: text } : trip.cover,
    days: trip.days.map((d) => (d.photos.some((p) => p.id === photoId) ? { ...d, photos: d.photos.map((p) => (p.id === photoId ? { ...p, caption: text } : p)) } : d)),
  };
}

/** One photo wide and up to four beside it: which, and how many more the last one stands for. */
export function mosaicOf<P extends { id: string; width: number | null; height: number | null }>(photos: P[], coverId: string | null): { large: P; beside: P[]; more: number } | null {
  if (photos.length === 0) return null;
  const isWide = (p: P) => p.width !== null && p.height !== null && p.width > p.height;
  const large = photos.find((p) => p.id === coverId) ?? photos.find(isWide) ?? photos[0];
  const others = photos.filter((p) => p !== large);
  return { large, beside: others.slice(0, 4), more: Math.max(0, others.length - 4) };
}
