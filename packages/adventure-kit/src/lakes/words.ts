import { counted, kilometers, spanOf } from '../words/adventures.ts';
import { count, hoursMinutes } from '../words/format.ts';
import type { Fact } from '../ui/Facts.tsx';
import type { LakeListed, LapShown, LapSumsShown } from './types.ts';

/** `4 of 10` */
export const doneText = (lakes: { sums: { count: number } }[]): string => `${lakes.filter(({ sums }) => sums.count > 0).length} of ${lakes.length}`;

/** What a list says of one lake below its name. */
export function lakeText({ loopMeters, sums }: Pick<LakeListed, 'loopMeters' | 'sums'>): string {
  const around = `${kilometers(loopMeters)} around`;
  return sums.count === 0 ? `${around}, still to ride` : `${around}, ridden ${sums.count === 1 ? 'once' : `${count(sums.count)} times`}`;
}

export const lakeFacts = ({ count: laps, fastestSeconds, distanceMeters, durationSeconds }: LapSumsShown): Fact[] => [
  { number: count(laps), text: laps === 1 ? 'time around' : 'times around' },
  ...(fastestSeconds === null ? [] : [{ number: hoursMinutes(fastestSeconds), text: 'fastest' }]),
  { number: kilometers(distanceMeters), text: 'in all' },
  { number: count(durationSeconds / 3600), text: 'hours' },
];

/** `14 to 18 June 2021, 5 days. 99 km in 9h 24m, 485 m up.` */
export function lapText({ from, to, dayCount, distanceMeters, durationSeconds, elevationGainMeters, rideMeters }: LapShown): string {
  const days = dayCount > 1 ? `, ${counted(dayCount, 'day', 'days')}` : '';
  const up = elevationGainMeters === null ? '' : `, ${count(elevationGainMeters)} m up`;
  const ride = rideMeters === null ? '' : ` Part of a ride of ${kilometers(rideMeters)}.`;
  return `${spanOf(from, to)}${days}. ${kilometers(distanceMeters)} in ${rideMeters === null ? '' : 'about '}${hoursMinutes(durationSeconds)}${up}.${ride}`;
}
