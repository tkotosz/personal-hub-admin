import { daysBetween } from './days.ts';
import { count } from './format.ts';

/** How trips and trails are written, in a list of them and on their own pages. */
export type TrailKind = 'ON_FOOT' | 'BY_BIKE';
export const TRAIL_COLORS: Record<TrailKind, string> = { ON_FOOT: '#4aa8ff', BY_BIKE: '#fb923c' };

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `1 to 9 May 2026`, `28 April to 3 May 2026`, `30 December 2026 to 2 January 2027`; one day alone as `1 May 2026`, and one that goes on as `Since 1 May 2026`. */
export function spanOf(from: string, to: string | null): string {
  if (to === null) return `Since ${spanOf(from, from)}`;
  const [[year, month, date], [lastYear, lastMonth, lastDate]] = [from.split('-').map(Number), to.split('-').map(Number)];
  const last = `${lastDate} ${MONTHS[lastMonth - 1]} ${lastYear}`;
  if (from === to) return last;
  if (year !== lastYear) return `${date} ${MONTHS[month - 1]} ${year} to ${last}`;
  return month === lastMonth ? `${date} to ${last}` : `${date} ${MONTHS[month - 1]} to ${last}`;
}

export const counted = (n: number, one: string, more: string): string => `${count(n)} ${n === 1 ? one : more}`;
export const daysText = (from: string, to: string): string => counted(daysBetween(from, to) + 1, 'day', 'days');

export const kilometers = (meters: number): string => `${count(meters / 1000)} km`;
/** 0% only when nothing was done, 100% only when everything was. */
export function percent(done: number, all: number): string {
  if (done <= 0 || all <= 0) return '0%';
  return done >= all ? '100%' : `${Math.min(99, Math.max(1, Math.round((100 * done) / all)))}%`;
}

/** `1, 2 and 5` */
export const listed = (words: (string | number)[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
export const stagesText = (numbers: number[]): string => (numbers.length === 0 ? 'Beside the trail' : `${numbers.length === 1 ? 'Stage' : 'Stages'} ${listed(numbers)}`);
