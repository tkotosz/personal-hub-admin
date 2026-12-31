import type { Coordinate } from '../activities/trackMap.ts';
import { decoded } from '../activities/polyline.ts';
import type { Done, StagePart, Trail, TrailOuting, TrailStage, TrailStamp } from './api.ts';

/** A trail as the page measures it: pure, so unit-tested. */
export type StageOnWay = TrailStage & {
  line: Coordinate[];
  /** Meters of the trail before it. */
  startsAt: number;
};
export type Way = { stages: StageOnWay[]; meters: number; lowest: number; highest: number };

export function wayOf(stages: TrailStage[]): Way {
  let startsAt = 0;
  const onWay = stages.map((stage) => {
    const one = { ...stage, line: decoded(stage.route), startsAt };
    startsAt += stage.distanceMeters;
    return one;
  });
  const heights = stages.flatMap((s) => s.heights);
  const lowest = heights.reduce((a, b) => Math.min(a, b), heights[0] ?? 0);
  // at least 200 meters apart, so that a flat trail looks flat
  return { stages: onWay, meters: startsAt, lowest, highest: heights.reduce((a, b) => Math.max(a, b), lowest + 200) };
}

export type Spot = { stage: StageOnWay; point: number; meters: number };

/** The point nearest to a place given in meters from the trail's start. */
export function spotAt(way: Way, meters: number): Spot {
  const at = Math.max(0, Math.min(way.meters, meters));
  const stage = way.stages.findLast((s) => s.startsAt <= at) ?? way.stages[0];
  const share = stage.distanceMeters === 0 ? 0 : Math.min(1, (at - stage.startsAt) / stage.distanceMeters);
  return { stage, point: Math.round(share * (stage.line.length - 1)), meters: at };
}

export const isWalked = (stage: TrailStage, point: number): boolean => stage.isDone || stage.doneParts.some(({ from, to }) => point >= from && point <= to);

/** All of a stage that is done, so a finished trail has nothing left. */
export function doneMetersOf(stage: TrailStage): number {
  if (stage.isDone) return stage.distanceMeters;
  return (stage.doneParts.reduce((sum, { from, to }) => sum + to - from + 1, 0) / stage.heights.length) * stage.distanceMeters;
}

/** Where a stage is done, as shares of it from 0 to 1. */
export function doneShares(stage: TrailStage): { from: number; to: number }[] {
  if (stage.isDone) return [{ from: 0, to: 1 }];
  const last = stage.heights.length - 1;
  return stage.doneParts.map(({ from, to }) => ({ from: from / last, to: to / last }));
}

/** The parts of a stage still ahead; each begins and ends where a done one does, so the line has no gaps. */
export function aheadParts(stage: TrailStage): StagePart[] {
  if (stage.isDone) return [];
  const parts: StagePart[] = [];
  let from = 0;
  for (const done of stage.doneParts) {
    if (done.from > from) parts.push({ from, to: done.from });
    from = done.to;
  }
  if (from < stage.heights.length - 1) parts.push({ from, to: stage.heights.length - 1 });
  return parts;
}

/** One pixel of the strip of heights. */
export type Column = { height: number; stage: StageOnWay; isWalked: boolean };

/** The whole trail in so many columns, each as high as the highest point in it. */
export function columnsOf(way: Way, width: number): Column[] {
  return Array.from({ length: width }, (_, x) => {
    const [{ stage, point }, next] = [spotAt(way, (x / width) * way.meters), spotAt(way, ((x + 1) / width) * way.meters)];
    const last = next.stage === stage ? next.point : stage.heights.length - 1;
    return { height: stage.heights.slice(point, last + 1).reduce((a, b) => Math.max(a, b)), stage, isWalked: isWalked(stage, point) };
  });
}

/** The climb of a stage still ahead, counted as the service counts all of it: from point to point. */
export const climbAhead = (stage: TrailStage): number =>
  aheadParts(stage).reduce((sum, { from, to }) => sum + stage.heights.slice(from, to).reduce((up, height, i) => up + Math.max(0, stage.heights[from + i + 1] - height), 0), 0);

/** What is told together: a stage of several outings, or several stages of one. */
export type Chapter = { stages: StageOnWay[]; outings: TrailOuting[] };

/**
 * The chapters of a trail in the order of its stages, whenever they were done. A chapter has exactly the stages of one of its
 * outings, and those of the others are among them. So days that each end in the middle of a stage stay chapters of their own, which then share it.
 */
export function chaptersOf(way: Way, outings: TrailOuting[]): Chapter[] {
  let groups: { numbers: number[]; outings: TrailOuting[] }[] = [];
  const isWithin = (some: number[], all: number[]) => (some.length === 0 ? all.length === 0 : some.every((n) => all.includes(n)));
  for (const outing of outings) {
    const home = groups.findLast((g) => isWithin(outing.stages, g.numbers));
    if (home !== undefined) {
      home.outings.push(outing);
      continue;
    }
    const within = groups.filter((g) => isWithin(g.numbers, outing.stages));
    groups = [...groups.filter((g) => !within.includes(g)), { numbers: outing.stages, outings: [...within.flatMap((g) => g.outings), outing] }];
  }
  // one that is not on the trail as it is drawn now comes last
  const [begins, ends] = [(c: Chapter) => c.stages[0]?.startsAt ?? way.meters, (c: Chapter) => c.stages.at(-1)?.startsAt ?? way.meters];
  return groups
    .map((g) => ({ stages: way.stages.filter((s) => g.numbers.includes(s.number)), outings: g.outings.toSorted((a, b) => a.activity.startedAt.localeCompare(b.activity.startedAt)) }))
    .sort((a, b) => begins(a) - begins(b) || ends(a) - ends(b));
}

/** The stamps got, each with the chapter of the day it was got on, and rather with one of its own stage. */
export function stampsOf(chapters: Chapter[], stamps: TrailStamp[]): Map<Chapter, TrailStamp[]> {
  const got = new Map(chapters.map((c) => [c, [] as TrailStamp[]]));
  for (const stamp of stamps) {
    const ofDay = chapters.filter((c) => c.outings.some((o) => o.day === stamp.stampedOn));
    const home = ofDay.find((c) => c.stages.some((s) => s.number === stamp.stage)) ?? ofDay[0];
    if (home !== undefined) got.get(home)!.push(stamp);
  }
  return got;
}

/** Where the owner goes on: the first stage not done after the latest outing, else the first one of all. Null on a finished trail. */
export function nextStage(way: Way, outings: TrailOuting[]): StageOnWay | null {
  const after = Math.max(-1, ...(outings.at(-1)?.stages ?? []).map((n) => way.stages.findIndex((s) => s.number === n)));
  return way.stages.slice(Math.max(0, after)).find((s) => !s.isDone) ?? way.stages.find((s) => !s.isDone) ?? null;
}

/** A longer way than this around a part of a stage, and the part is still ahead. */
const AROUND = 1000;

/** Where a stage goes on, in meters from the trail's start: behind what was done from its beginning. */
export function goesOnAt(stage: StageOnWay): number {
  const step = stage.distanceMeters / (stage.heights.length - 1);
  let at = 0;
  for (const { from, to } of stage.doneParts) {
    if ((from - at) * step > AROUND) break;
    at = to;
  }
  return stage.startsAt + at * step;
}

/** How the trail goes on when it goes as it went so far: days as numbers since 1970. */
export type Pace = { steps: { day: number; meters: number }[]; today: number; end: number; perOuting: number; outingsLeft: number };

const DAY_MS = 86_400_000;
/** Less than half a year says nothing. */
const SOON = 180;

export function paceOf({ outings, doneMeters, distanceMeters, state }: Pick<Trail, 'outings' | 'doneMeters' | 'distanceMeters' | 'state'>, today: string): Pace | null {
  const dayOf = (day: string) => Date.parse(day) / DAY_MS;
  const [first] = outings;
  const onTrail = outings.reduce((sum, o) => sum + o.onTrailMeters, 0);
  if (state === 'FINISHED' || first === undefined || onTrail === 0 || doneMeters <= 0) return null;
  const [from, now] = [dayOf(first.day), Math.max(dayOf(today), dayOf(outings.at(-1)!.day))];
  if (now - from < SOON) return null;
  let meters = 0;
  // what was done twice counts once: each outing gets its share of what is done
  const steps = outings.map((o) => ({ day: dayOf(o.day), meters: (meters += (o.onTrailMeters / onTrail) * doneMeters) }));
  const perOuting = doneMeters / outings.length;
  const left = distanceMeters - doneMeters;
  return { steps, today: now, end: now + left / (doneMeters / (now - from)), perOuting, outingsLeft: Math.ceil(left / perOuting) };
}

/** The trail with what an answer about an activity changed. */
export function withDone(trail: Trail, { stages, stamps, ...rest }: Done): Trail {
  const byNumber = new Map(stages.map((s) => [s.number, s]));
  return { ...trail, ...rest, stages: trail.stages.map((s) => ({ ...s, ...byNumber.get(s.number) })), stamps: trail.stamps.map((s, i) => ({ ...s, ...stamps[i] })) };
}
