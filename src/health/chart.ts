import { addDays, daysBetween, today } from '../ui/days.ts';
import { hoursMinutes, monthName } from '../ui/format.ts';
import type { HeartPoint, Period, SleepPoint, TrendPoint } from './api.ts';

/** How far back the chart goes, and how fine its points are: about as many as a phone can show. */
export const RANGES = {
  '3m': { label: '3 months', days: 91, by: 'DAY' },
  '1y': { label: '1 year', days: 365, by: 'WEEK' },
  all: { label: 'All', days: null, by: 'MONTH' },
} as const satisfies Record<string, { label: string; days: number | null; by: Period }>;
export type Range = keyof typeof RANGES;

export const isRange = (text: string | null): text is Range => text !== null && Object.hasOwn(RANGES, text);

/** The moment a range starts at; null for everything. */
export function rangeStart(range: Range, now: Date): string | null {
  const { days } = RANGES[range];
  return days === null ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).toISOString();
}

/** The first day of a range; null for everything. */
export function rangeDay(range: Range, now: Date): string | null {
  const { days } = RANGES[range];
  return days === null ? null : addDays(today(now), -days);
}

/** One thing a chart draws of a trend's points: its value, how that is written, and what else a point says of it. */
export type MeasureOf<P> = { label: string; unit: string; of: (point: P) => number | null; text: (value: number) => string; more?: (point: P) => string | null };

/** What the charts can draw, one at a time: each has a scale of its own. */
export const WEIGHT_MEASURES = {
  weight: {
    label: 'Weight',
    unit: 'kg',
    of: (p) => p.averageKilograms,
    text: kilograms,
    more: (p) => (p.count > 1 ? `${p.lowestKilograms.toFixed(1)} to ${p.highestKilograms.toFixed(1)}, ${p.count} times` : null),
  },
  fat: { label: 'Body fat', unit: '%', of: (p) => p.bodyFatPercent, text: (v) => `${v.toFixed(1)} %` },
  muscle: { label: 'Muscle', unit: 'kg', of: (p) => p.muscleMassKilograms, text: kilograms },
} satisfies Record<string, MeasureOf<TrendPoint>>;

/** Lengths of sleep are drawn in hours and read in hours and minutes. */
const hoursOf = (minutes: number | null): number | null => (minutes === null ? null : minutes / 60);
const hours = (value: number): string => hoursMinutes(Math.round(value * 60) * 60);
export const minutes = (value: number): string => hoursMinutes(value * 60);

export const SLEEP_MEASURES = {
  asleep: {
    label: 'Asleep',
    unit: 'hours',
    of: (p) => hoursOf(p.averageMinutes),
    text: hours,
    more: (p) => (p.count > 1 ? `${minutes(p.shortestMinutes)} to ${minutes(p.longestMinutes)}, ${p.count} nights` : null),
  },
  score: { label: 'Score', unit: 'of 100', of: (p) => p.score, text: (v) => `${Math.round(v)} of 100` },
  deep: { label: 'Deep', unit: 'hours', of: (p) => hoursOf(p.deepMinutes), text: hours },
  rem: { label: 'REM', unit: 'hours', of: (p) => hoursOf(p.remMinutes), text: hours },
} satisfies Record<string, MeasureOf<SleepPoint>>;

export const HEART_MEASURES = {
  resting: {
    label: 'Resting heart rate',
    unit: 'bpm',
    of: (p) => p.averageResting,
    text: (v) => `${Math.round(v)} bpm`,
    more: (p) => (p.count > 1 ? `${p.lowestResting} to ${p.highestResting}, ${p.count} days` : null),
  },
  hrv: { label: 'Variability (HRV)', unit: 'ms', of: (p) => p.averageHrv, text: (v) => `${Math.round(v)} ms` },
} satisfies Record<string, MeasureOf<HeartPoint>>;

export type Dot<P> = { day: string; value: number; point: P };

/** The points that have the measure, the oldest first. */
export function dots<P extends { startsOn: string }>(points: P[], measure: MeasureOf<P>): Dot<P>[] {
  return points.flatMap((point) => {
    const value = measure.of(point);
    return value === null ? [] : [{ day: point.startsOn, value, point }];
  });
}

/** The average of a measure over the days up to four weeks before the last one; null without any. */
export function usual<P extends { startsOn: string }>(points: P[], measure: MeasureOf<P>): number | null {
  const last = points.at(-1)?.startsOn;
  if (last === undefined || Number.isNaN(Date.parse(last))) return null;
  const within = dots(points, measure).filter((d) => d.day > addDays(last, -28));
  return within.length === 0 ? null : within.reduce((sum, d) => sum + d.value, 0) / within.length;
}

/** Round values for the lines across: 3 to 6 of them, around the lowest and the highest. */
export function gridValues(low: number, high: number): number[] {
  const span = Math.max(high - low, 0.5);
  const step = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100].find((s) => span / s <= 4) ?? 10 ** Math.ceil(Math.log10(span / 4));
  const first = Math.floor(low / step);
  const last = Math.max(Math.ceil(high / step), first + 2);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(1)));
}

/** The firsts of months to name under the chart, at most `most` of them; January with its year. */
export function monthTicks(from: string, to: string, most: number): { day: string; label: string }[] {
  const months: string[] = [];
  const [year, month] = from.split('-').map(Number);
  for (let i = 0; ; i++) {
    const day = new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 10);
    if (day > to) break;
    if (day >= from) months.push(day);
  }
  const every = [1, 2, 3, 6, 12, 24, 60].find((n) => months.length / n <= most) ?? 120;
  return months
    .filter((day) => ((Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1) % every) === 0)
    .map((day) => ({ day, label: day.endsWith('-01-01') ? day.slice(0, 4) : monthName(Number(day.slice(5, 7))) }));
}

/** Where a day is between the first (0) and the last (1). */
export const place = (day: string, first: string, last: string): number => (first === last ? 0.5 : daysBetween(first, day) / daysBetween(first, last));

/** What a point stands for: `21 Dec 2026`, `Week of 21 Dec 2026`, `Dec 2026`. */
export function periodName(startsOn: string, by: Period): string {
  const [year, month, day] = startsOn.split('-').map(Number);
  if (by === 'MONTH') return `${monthName(month)} ${year}`;
  return `${by === 'WEEK' ? 'Week of ' : ''}${day} ${monthName(month)} ${year}`;
}

/** `82.4 kg` */
export function kilograms(value: number): string {
  return `${value.toFixed(1)} kg`;
}
/** `−0.6`, `+1.2`, `±0.0`: a change is said with its sign. */
export function signed(change: number): string {
  const text = Math.abs(change).toFixed(1);
  return `${text === '0.0' ? '±' : change < 0 ? '−' : '+'}${text}`;
}

/**
 * How the weight changed over about four weeks, from daily points: the average of the last 7 days
 * with a weigh-in in them against the 7 days four weeks before. Single days swing by more than a
 * month changes. Null without a weigh-in in both.
 */
export function monthChange(points: TrendPoint[]): number | null {
  const last = points.at(-1)?.startsOn;
  if (last === undefined || Number.isNaN(Date.parse(last))) return null;
  const average = (from: string, to: string): number | null => {
    const within = points.filter((p) => p.startsOn > from && p.startsOn <= to);
    return within.length === 0 ? null : within.reduce((sum, p) => sum + p.averageKilograms, 0) / within.length;
  };
  const before = average(addDays(last, -35), addDays(last, -28));
  return before === null ? null : average(addDays(last, -7), last)! - before;
}
