import type { PlanRoute } from './api.ts';

type Way = Pick<PlanRoute, 'climbMeters' | 'heights'>;

/** How far down a way goes: what is climbed, and how much lower than its start it ends. Null without heights. */
export const lossOf = ({ climbMeters, heights }: Way): number | null => (heights.length === 0 ? null : Math.max(0, climbMeters - (heights.at(-1)! - heights[0])));

/** All days of a trip together. Null when none says it, and when one with a climb does not: a part of it would be a wrong number. */
export function lossOfAll(ways: (Way | null)[]): number | null {
  const losses = ways.flatMap((way) => (way === null || (way.climbMeters === 0 && way.heights.length === 0) ? [] : [lossOf(way)]));
  return losses.length === 0 || losses.includes(null) ? null : losses.reduce<number>((sum, loss) => sum + loss!, 0);
}
