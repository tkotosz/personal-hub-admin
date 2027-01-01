import type { Fact } from '../ui/Facts.tsx';
import type { Slide } from '../ui/Viewer.tsx';
import { counted, kilometers, listed, MONTHS, spanOf, type TrailKind } from '../words/adventures.ts';
import { daysBetween, shortDay } from '../words/days.ts';
import { count } from '../words/format.ts';
import { clock, dayAt } from '../words/weather.ts';
import type { OutingShown, TrailPhotoShown, TrailShown } from './types.ts';
import { doneMetersOf, type Chapter, type Spot, type Way } from './way.ts';

/** How a trail is written: pure, so unit-tested. */
export const DONE_WORD: Record<TrailKind, string> = { ON_FOOT: 'walked', BY_BIKE: 'ridden' };

/** How many small photos stand in each row: at most four, and every row is full, so no place looks like a photo that is missing. */
export function rowsOf(photoCount: number): number[] {
  const rows = Math.ceil(photoCount / 4);
  const longer = photoCount % rows;
  return Array.from({ length: rows }, (_, i) => Math.floor(photoCount / rows) + (i >= rows - longer ? 1 : 0));
}

const DASH = / [–-] /;
/** `Mill – Harbor` and `Harbor – Ferry` are `Mill – Harbor – Ferry` together; names of another kind stand side by side. */
export function titleOf({ stages }: Chapter): string {
  const ways = stages.map((s) => s.name.split(DASH));
  if (stages.length < 2) return stages[0]?.name ?? 'Not on the trail as it is drawn now';
  if (ways.some((w) => w.length !== 2) || ways.some((w, i) => i > 0 && w[0] !== ways[i - 1][1])) return stages.map((s) => s.name).join(', ');
  return [ways[0][0], ...ways.map((w) => w[1])].join(' – ');
}

/** Where the trail ends, as its last stage says; null when it does not. */
export const endOf = (way: Way): string | null => way.stages.at(-1)?.name.split(DASH).slice(1).at(-1) ?? null;

/** `18 to 19 April 2026` for days in a row, else `4 and 18 October 2025`, `28 February and 3 March 2026`. */
export function datesOf(days: string[]): string {
  const all = [...new Set(days)].sort();
  if (all.length === 0) return '';
  if (daysBetween(all[0], all.at(-1)!) === all.length - 1) return spanOf(all[0], all.at(-1)!);
  const [year, month] = [(d: string) => d.slice(0, 4), (d: string) => d.slice(0, 7)];
  return listed(
    all.map((d, i) => {
      const after = all[i + 1];
      const monthName = MONTHS[Number(d.slice(5, 7)) - 1];
      if (after === undefined || year(after) !== year(d)) return `${Number(d.slice(8))} ${monthName} ${year(d)}`;
      return month(after) === month(d) ? String(Number(d.slice(8))) : `${Number(d.slice(8))} ${monthName}`;
    }),
  );
}

/** `37 km, 540 m up. 4 October 2025`; of stages not done yet `9 of 37 km` */
export function aboutChapter({ stages, outings }: Chapter): string {
  const [all, done, climb] = [stages.reduce((s, x) => s + x.distanceMeters, 0), stages.reduce((s, x) => s + doneMetersOf(x), 0), stages.reduce((s, x) => s + x.climbMeters, 0)];
  const dates = datesOf(outings.map((o) => o.day));
  if (stages.length === 0) return dates;
  return stages.every((s) => s.isDone) ? `${kilometers(all)}, ${count(climb)} m up. ${dates}` : `${count(done / 1000)} of ${kilometers(all)}. ${dates}`;
}

/** Kilometers from the trail's start or, on one whose first stages are missing, from the stage's. */
export function whereText(way: Way, { stage, meters }: Pick<Spot, 'stage' | 'meters'>): string {
  return way.stages[0].number === 1 ? `km ${count(meters / 1000)}` : `km ${count((meters - stage.startsAt) / 1000)} of stage ${stage.number}`;
}

/** What a stamping point is called: only the owner knows of the stamps in the book, everyone else is told where the way went. */
export type StampWords = { one: string; more: string; got: string };
export const STAMPS: StampWords = { one: 'stamp', more: 'stamps', got: 'Stamps' };
export const POINTS_PASSED: StampWords = { one: 'stamping point passed', more: 'stamping points passed', got: 'Stamping points passed' };

/** The trail in numbers; what there is none of is left out. */
export function factsOf({ stamps, outings }: Pick<TrailShown, 'stamps' | 'outings'>, { one, more }: StampWords): Fact[] {
  const got = stamps.filter((s) => s.stampedOn !== null).length;
  const climb = outings.reduce((sum, o) => sum + (o.activity.elevationGainMeters ?? 0), 0);
  const summits = new Set(outings.flatMap((o) => o.summits.map((s) => s.name))).size;
  const towns = outings.reduce((sum, o) => sum + newTowns(o).length, 0);
  return [
    ...(stamps.length > 0 ? [{ number: count(got), text: `of ${counted(stamps.length, one, more)}` }] : []),
    ...(climb > 0 ? [{ number: count(climb), text: 'meters up' }] : []),
    ...(summits > 0 ? [{ number: count(summits), text: summits === 1 ? 'summit' : 'summits' }] : []),
    ...(towns > 0 ? [{ number: count(towns), text: towns === 1 ? 'new town' : 'new towns' }] : []),
  ];
}

export const newTowns = (outing: OutingShown): string[] => outing.towns.filter((t) => t.isFirst).map((t) => t.name);
export const summitsText = (outing: OutingShown): string => listed(outing.summits.map((s) => (s.elevationMeters === null ? s.name : `${s.name} (${count(s.elevationMeters)} m)`)));

/** The heights of a stage as a filled shape in a box of 100 by 100. */
export function shapeOf(heights: number[], points = 120): string {
  if (heights.length < 2) return '';
  const step = Math.max(1, Math.floor(heights.length / points));
  const some = heights.filter((_, i) => i % step === 0);
  const lowest = Math.min(...some);
  const highest = Math.max(lowest + 200, ...some);
  return `M0 100${some.map((h, i) => `L${((i / (some.length - 1)) * 100).toFixed(1)} ${(88 - ((h - lowest) / (highest - lowest)) * 84).toFixed(1)}`).join('')}L100 100Z`;
}

/** `Stage 2, km 34, Fri 1 May 2026 at 09:12`; where no times are told, with the day of its outing. */
export function slidesOf(photos: (TrailPhotoShown & { day: string; isMain: boolean })[], way: Way, timeZone: string | undefined): Slide[] {
  return photos.map(({ photo, stage, alongMeters, day, isMain }) => {
    const on = way.stages.find((s) => s.number === stage);
    const where = on === undefined || alongMeters === null ? '' : `${way.stages[0].number === 1 ? `Stage ${stage}, ` : ''}${whereText(way, { stage: on, meters: alongMeters })}, `;
    const isTimed = photo.takenAt !== undefined && timeZone !== undefined;
    const taken = isTimed ? dayAt(new Date(photo.takenAt!), timeZone) : day;
    return { photo, about: `${where}${shortDay(taken)} ${taken.slice(0, 4)}${isTimed ? ` at ${clock(photo.takenAt!, timeZone)}` : ''}`, among: 'the outing', isMain };
  });
}
