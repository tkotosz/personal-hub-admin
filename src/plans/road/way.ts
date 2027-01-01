import type { PlanBackup, PlanDayKind, PlanRoute } from '../api.ts';
import { clock } from './words.ts';

/** How long the rest of a way takes, where one is between two places, and the way around. */

/** Meters climbed from a place to the end, as the heights say; less than 5 meters are no climb. */
function climbFrom({ alongMeters, heights }: PlanRoute, from: number): number {
  let climbed = 0;
  let low: number | null = null;
  heights.forEach((height, i) => {
    if (alongMeters[i] < from) return;
    if (low !== null && height > low + 5) {
      climbed += height - low;
      low = height;
    } else if (low === null || height < low) low = height;
  });
  return climbed;
}

const SHORT_STOPS = 1.15;

/**
 * Minutes from a place on a way to its end, short stops included, in steps of 5. By bike at the owner's pace, where unpaved
 * kilometers count a fifth more. On foot 5 km an hour and an hour more for each 600 meters up.
 */
export function restOfWay(kind: PlanDayKind, route: PlanRoute, from: number): number {
  const km = Math.max(0, route.distanceMeters - from) / 1000;
  const whole = climbFrom(route, 0);
  const up = whole > 0 ? (climbFrom(route, from) * route.climbMeters) / whole : (route.climbMeters * km * 1000) / (route.distanceMeters || 1);
  const rough = route.unpaved.reduce((sum, { fromMeters, toMeters }) => sum + Math.max(0, toMeters - Math.max(fromMeters, from)), 0) / 1000;
  const minutes = kind === 'HIKE' ? 12 * km + up / 10 : 2.49 * (km + 0.2 * rough) + 0.08 * up;
  return Math.ceil((minutes * SHORT_STOPS) / 5) * 5;
}

/** Places on the way with their minutes, both rising: where one is when. */
export type Anchor = { along: number; at: number };

function between(anchors: Anchor[], value: number, by: 'along' | 'at', wanted: 'along' | 'at'): number {
  if (value <= anchors[0][by]) return anchors[0][wanted];
  const i = anchors.findIndex((anchor) => value <= anchor[by]);
  if (i < 0) return anchors.at(-1)![wanted];
  const [from, to] = [anchors[i - 1], anchors[i]];
  return from[wanted] + ((to[wanted] - from[wanted]) * (value - from[by])) / (to[by] - from[by] || 1);
}
/** How far one is at a minute, in meters. */
export const placeAt = (anchors: Anchor[], minute: number): number => between(anchors, minute, 'at', 'along');
/** When one is at a place. */
export const timeAt = (anchors: Anchor[], along: number): number => between(anchors, along, 'along', 'at');

export type AroundStep = { when: string; what: string; end: string };
/** To be at the ferry before it leaves. */
const BOARDING = 5;

/**
 * The way around, worked out from a minute on: the next ferry of each list, and the longest wait where only "about every so many
 * minutes" is known. `arrivesAt` is null when a ferry does not go any more that day.
 */
export function around(kind: PlanDayKind, legs: PlanBackup['legs'], from: number): { steps: AroundStep[]; arrivesAt: number | null } {
  const steps: AroundStep[] = [];
  const go = kind === 'HIKE' ? 'Walk' : 'Ride';
  let at = from;
  for (const leg of legs) {
    if (leg.ferry === null) {
      steps.push({ when: clock(at), what: `${go} ${leg.rideMeters === null ? '' : `${Math.round(leg.rideMeters / 1000)} km `}to ${leg.to ?? 'the end'}`, end: `there ${clock(at + leg.minutes)}` });
      at += leg.minutes;
    } else if (leg.everyMinutes !== null) {
      steps.push({ when: `by ${clock(at + leg.everyMinutes)}`, what: `Ferry ${leg.ferry}`, end: `about every ${leg.everyMinutes === 60 ? 'hour' : `${leg.everyMinutes} min`}` });
      at += leg.everyMinutes + leg.minutes;
    } else {
      const next = leg.departures.find((departure) => departure >= at + BOARDING);
      if (next === undefined) {
        const last = leg.departures.at(-1);
        steps.push({ when: '', what: `No more ferry ${leg.ferry} today`, end: last === undefined ? '' : `last ${clock(last)}` });
        return { steps, arrivesAt: null };
      }
      steps.push({ when: clock(next), what: `Ferry ${leg.ferry}`, end: `about ${leg.minutes} min` });
      at = next + leg.minutes;
    }
  }
  return { steps, arrivesAt: at };
}
