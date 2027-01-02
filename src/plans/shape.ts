import type { PlanDay, PlanPictures, PlanRoute, TripPlan } from './api.ts';

/** A plan as the pages draw it, made of what came from the hub: for the owner and for guests, so without a question to anything. */

const rising = (of: PlanRoute | null): PlanRoute | null => of && { ...of, points: of.points.toSorted((a, b) => a.alongMeters - b.alongMeters) };
/** The hub keeps points and departures as they were given, so one added later stands at the end: here they come by kilometer and by time. */
export const inOrder = (plan: TripPlan): TripPlan => ({
  ...plan,
  days: plan.days.map((day) => ({
    ...day, route: rising(day.route), versions: day.versions.map((version) => ({ ...version, route: rising(version.route) })), otherWays: day.otherWays.map((way) => ({ ...way, route: rising(way.route)! })),
    backup: day.backup && { ...day.backup, legs: day.backup.legs.map((leg) => ({ ...leg, departures: leg.departures.toSorted((a, b) => a - b) })) },
  })),
});

/** No two sights of a day have the same name. */
export function withPictures<T extends Pick<PlanDay, 'number' | 'sights'>>(day: T, pictures: PlanPictures): T {
  const own = pictures.find(({ number }) => number === day.number)?.sights;
  return { ...day, sights: day.sights.map((sight) => ({ ...sight, picture: own?.find(({ name }) => name === sight.name)?.picture ?? null })) };
}
