/**
 * How the app writes numbers, sizes and moments: pure, so unit-tested. Days are the owner's local
 * `YYYY-MM-DD` texts; moments are ISO texts shown in the browser's time zone.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** `12 450` (a thin group space, as the owner reads numbers). */
export function count(n: number): string {
  return Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
}

/** 48 612 m → `48.6 km`; under 10 km one decimal, from 100 km none. */
export function km(meters: number): string {
  const value = meters / 1000;
  return `${value >= 100 ? count(value) : value.toFixed(1)} km`;
}

/** 8040 s → `2h 14m`; under an hour `45m`. */
export function hoursMinutes(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h === 0 ? `${m}m` : `${h}h ${String(m).padStart(2, '0')}m`;
}

/** A moment relative to now: `just now`, `12 min ago`, `17:55` today, `Sun`, `3 Dec`, `3 Dec 2025`. */
export function when(isoMoment: string, now: Date = new Date()): string {
  const at = new Date(isoMoment);
  const minutes = Math.round((now.getTime() - at.getTime()) / 60_000);
  if (minutes >= 0 && minutes < 1) return 'just now';
  if (minutes >= 0 && minutes < 60) return `${minutes} min ago`;
  const days = dayDifference(at, now);
  if (days === 0) return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  if (days === 1) return 'yesterday';
  if (days > 1 && days < 7) return DAYS[at.getDay()];
  return at.getFullYear() === now.getFullYear() ? `${at.getDate()} ${MONTHS[at.getMonth()]}` : `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}`;
}

/** Whole calendar days from `a` to `b` in the browser's time zone. */
function dayDifference(a: Date, b: Date): number {
  const start = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

/** `Monday, 15 December` */
export function longDate(now: Date): string {
  return now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** The first moment of the week (Monday 00:00) or month the day is in, local time. */
export function startOf(unit: 'week' | 'month', now: Date): Date {
  if (unit === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

/** A Date as the owner's `YYYY-MM-DD` day. */
export function day(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The ISO week of the day, as the activities service keys its weeks: `2026-W51`. */
export function isoWeek(date: Date): string {
  // The week belongs to the year its Thursday is in; week 1 is the one with 4 January.
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((thursday.getUTCDay() + 6) % 7));
  const year = thursday.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() + 3 - ((firstThursday.getUTCDay() + 6) % 7));
  const week = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** `Dec` for month 12 (1-based). */
export const monthName = (month: number): string => MONTHS[month - 1];

/** 3165708 → `3.0 MB`. */
export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** `cycling`, `trail_running` → `Cycling`, `Trail running`; Garmin numbers some (`…_v2`), which says nothing. */
export function sportName(sport: string): string {
  const words = sport.replace(/_v\d+$/, '').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
