import type { PlanRoute } from './api.ts';

type Way = Pick<PlanRoute, 'climbMeters' | 'alongMeters' | 'heights'>;

/**
 * How far down a way goes: what is climbed, and how much lower than its start it ends. Null without heights. A ferry or a train, whose
 * two ends are equally far along, is left out, as it is in the climb.
 */
export function lossOf({ climbMeters, alongMeters, heights }: Way): number | null {
  if (heights.length === 0) return null;
  const rise = heights.reduce((sum, height, i) => (i === 0 || alongMeters[i] === alongMeters[i - 1] ? sum : sum + height - heights[i - 1]), 0);
  return Math.max(0, climbMeters - rise);
}

/** All days of a trip together. Null when none says it, and when one with a climb does not: a part of it would be a wrong number. */
export function lossOfAll(ways: (Way | null)[]): number | null {
  const losses = ways.flatMap((way) => (way === null || (way.climbMeters === 0 && way.heights.length === 0) ? [] : [lossOf(way)]));
  return losses.length === 0 || losses.includes(null) ? null : losses.reduce<number>((sum, loss) => sum + loss!, 0);
}
