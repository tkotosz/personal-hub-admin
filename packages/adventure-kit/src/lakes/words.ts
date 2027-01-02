import type { Fact } from '../ui/Facts.tsx';
import type { Slide } from '../ui/Viewer.tsx';
import { counted, kilometers, MONTHS, spanOf } from '../words/adventures.ts';
import { count, hoursMinutes } from '../words/format.ts';
import type { LakeListed, LapShown, LapSumsShown } from './types.ts';

/** How lakes and laps are written: pure, so unit-tested. */
type Counted = { loopMeters: number; sums: { count: number } };

/** `4 of 10` */
export const doneText = (lakes: Counted[]): string => `${lakes.filter(({ sums }) => sums.count > 0).length} of ${lakes.length}`;

/** `4 to go, 91 km`, or that there is none. */
export function leftText(lakes: Counted[]): string {
  const left = lakes.filter(({ sums }) => sums.count === 0);
  return left.length === 0 ? 'None left to ride' : `${left.length} to go, ${kilometers(left.reduce((sum, { loopMeters }) => sum + loopMeters, 0))}`;
}

/** `96 km around. First in June 2021, last on 4 October 2026.` Of a lake that was ridden around once: when. */
export function aboutLake({ loopMeters, sums }: Pick<LakeListed, 'loopMeters' | 'sums'>): string {
  const around = `${kilometers(loopMeters)} around.`;
  const { count: laps, distanceMeters, firstFrom, firstTo, lastTo, rideMeters } = sums;
  if (laps === 0 || firstFrom === null || firstTo === null || lastTo === null) return around;
  const ride = rideMeters === null ? '' : `, on a ride of ${kilometers(rideMeters)}`;
  if (laps === 1) return `${around} ${spanOf(firstFrom, firstTo)}${rideMeters === null ? '' : `: ${kilometers(distanceMeters)}${ride}`}.`;
  const [year, month] = firstFrom.split('-').map(Number);
  const first = firstFrom === firstTo ? `on ${spanOf(firstFrom, firstTo)}` : `in ${MONTHS[month - 1]} ${year}`;
  return `${around} First ${first}, last on ${spanOf(lastTo, lastTo)}${ride}.`;
}

/** Whole minutes, never rounded up: who was around in 4:43:38 was not as slow as 4h 44m. */
export const lapHours = (seconds: number): string => hoursMinutes(Math.floor(seconds / 60) * 60);

const timesAround = (laps: number): Fact => ({ number: count(laps), text: 'times around' });
const fastestOf = (seconds: number | null): Fact[] => (seconds === null ? [] : [{ number: lapHours(seconds), text: 'fastest' }]);
const upOf = (meters: number | null): Fact[] => (meters === null ? [] : [{ number: count(meters), text: 'meters up' }]);

/** A lake on the list in numbers. Of one that was only a part of a longer ride the line above says it all. */
export function listedFacts({ count: laps, fastestSeconds, distanceMeters, durationSeconds, elevationGainMeters, rideMeters }: LapSumsShown): Fact[] {
  const inAll: Fact = { number: kilometers(distanceMeters), text: 'in all' };
  if (rideMeters !== null) return laps === 1 ? [] : [timesAround(laps), inAll];
  if (laps === 1) return [{ number: lapHours(durationSeconds), text: 'on the way' }, ...upOf(elevationGainMeters)];
  return [timesAround(laps), ...(fastestSeconds === null ? [inAll] : fastestOf(fastestSeconds)), ...upOf(elevationGainMeters)];
}

/** All laps in numbers. A single one is told as what it was. */
export function lakeFacts({ count: laps, fastestSeconds, distanceMeters, durationSeconds, elevationGainMeters, rideMeters }: LapSumsShown): Fact[] {
  if (laps === 1) return [{ number: `${rideMeters === null ? '' : '~'}${lapHours(durationSeconds)}`, text: 'on the way' }, { number: kilometers(distanceMeters), text: 'around' }, ...upOf(elevationGainMeters)];
  return [timesAround(laps), ...fastestOf(fastestSeconds), { number: kilometers(distanceMeters), text: 'in all' }, { number: count(durationSeconds / 3600), text: 'hours' }];
}

/** Beside its bar: `5 days`, `4h 27m *` with the star of one that does not count as the fastest, `~5h 36m` of a part of a longer ride. */
export function lapTime({ dayCount, durationSeconds, rideMeters, notFastestBecause }: LapShown): string {
  const time = dayCount > 1 ? counted(dayCount, 'day', 'days') : `${rideMeters === null ? '' : '~'}${lapHours(durationSeconds)}`;
  return notFastestBecause === null ? time : `${time} *`;
}

/** The same to be heard, with its name. */
export function lapLabel(lap: LapShown): string {
  const { name, from, to, isFastest, notFastestBecause } = lap;
  return `${name}, ${spanOf(from, to)}, ${lapTime({ ...lap, notFastestBecause: null }).replace('~', 'about ')}${isFastest ? ', the fastest' : ''}${notFastestBecause === null ? '' : ', does not count as the fastest'}`;
}

/** `14 to 18 June 2021, 5 days. 99 km in 9h 24m, 485 m up.` */
export function lapText({ from, to, dayCount, distanceMeters, durationSeconds, elevationGainMeters, rideMeters }: LapShown): string {
  const days = dayCount > 1 ? `, ${counted(dayCount, 'day', 'days')}` : '';
  const up = elevationGainMeters === null ? '' : `, ${count(elevationGainMeters)} m up`;
  const ride = rideMeters === null ? '' : ` On a ride of ${kilometers(rideMeters)}.`;
  return `${spanOf(from, to)}${days}. ${kilometers(distanceMeters)} in ${rideMeters === null ? '' : 'about '}${lapHours(durationSeconds)}${up}.${ride}`;
}

/** Every photo of the laps, with the lap it is of. */
export const slidesOf = (laps: LapShown[]): Slide[] =>
  laps.flatMap((lap) => lap.photos.map((photo) => ({ photo, about: `${lap.name}, ${spanOf(lap.from, lap.to)}`, among: 'the lap', isMain: false })));
