/**
 * Calendar days: the owner's local `YYYY-MM-DD` texts, no time zone involved. Everything here is
 * pure.
 */
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 86_400_000;

function utc(day: string, moved = 0): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + moved));
}

/** Today in the browser's time zone. */
export function today(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function addDays(day: string, days: number): string {
  return utc(day, days).toISOString().slice(0, 10);
}

/** The Monday of a day's week. */
export function mondayOf(day: string): string {
  return addDays(day, -((utc(day).getUTCDay() + 6) % 7));
}

/** Whole days from one day to another (negative when the other is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / DAY_MS);
}

/** `Mon 14 Dec` (anything that is no day, as it is) */
export function shortDay(day: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  const at = utc(day);
  return `${DAY_NAMES[at.getUTCDay()]} ${at.getUTCDate()} ${MONTH_NAMES[at.getUTCMonth()]}`;
}

/** `Friday` */
export const weekday = (day: string): string => utc(day).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

/** How far a day is: `2 days over`, `today`, `tomorrow`, `in 5 days`. */
export function countdown(day: string, on: string): string {
  const left = daysBetween(on, day);
  if (left < 0) return `${-left} ${left === -1 ? 'day' : 'days'} over`;
  return left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
}

/** The day of a moment where the time zone is, such as 2026-05-01. */
export const dayIn = (timeZone: string, moment: string): string => new Date(moment).toLocaleDateString('en-CA', { timeZone });
