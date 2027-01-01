import type { PlanTime } from '../api.ts';
import type { DayChoice, RoadDay } from './choices.ts';
import { anchorsOf, placeAt, restOfWay, type Anchor } from './way.ts';

/** The times of a day as they are at a minute of it, with what was chosen. */
export type RoadTime = PlanTime & {
  /** Its place in the times of the day. */
  place: number;
  /** When the plan has it; `at` is when it is now. */
  plannedAt: number;
  /** For one that does not wait: when one is ready to leave for it, when one has to, and when one does as late as it is. */
  readyFrom: number | null;
  latest: number | null;
  leaveAt: number | null;
  isPast: boolean;
  isLate: boolean;
  /** It was missed, or comes after one that was. */
  isLost: boolean;
  /** So late, and nothing says whether one still makes it. */
  unsure: number | null;
};

/**
 * Where one is: `km` as chosen, or by the plan. `isFresh`: chosen just now, so it can be reckoned with. `isUnknown`: one could be at
 * the end by now, and no time says so; the whole way counts as ahead then, until the kilometer is set.
 */
export type Position = { km: number; isSet: boolean; isFresh: boolean; anchors: Anchor[]; isGuess: boolean; isUnknown: boolean };
const FRESH_FOR = 30;

/** When to leave at the latest, in steps of 5 minutes for a longer way. Null when the way is not known. */
export function latestFor({ beThereBy, wayMinutes, at }: PlanTime): number | null {
  if (wayMinutes === null) return null;
  const latest = (beThereBy ?? at) - wayMinutes;
  return wayMinutes < 20 ? latest : Math.floor(latest / 5) * 5;
}

export function positionOf(day: RoadDay, choice: DayChoice, minute: number): Position {
  // late as they are, so one is not further than that
  const { anchors, isGuess, isEndGuess } = anchorsOf({ ...day, times: moved(day, choice, minute, null).times }, choice.late);
  const length = (day.route?.distanceMeters ?? 0) / 1000;
  const { km, kmAt } = choice;
  const at = km ?? placeAt(anchors, minute) / 1000;
  const near = Math.round(Math.max(0, Math.min(length, at)));
  const isUnknown = km === undefined && isEndGuess && at > 0 && length - near < 1;
  return { km: isUnknown ? 0 : near, isSet: km !== undefined, isFresh: km !== undefined && minute - (kmAt ?? 0) <= FRESH_FOR, anchors, isGuess, isUnknown };
}

export type Moved = {
  times: RoadTime[];
  /** The one that was missed. */
  lost: RoadTime | null;
  /** A road that is closed when one gets there. Not missed: one waits, or goes another way. */
  shut: RoadTime | null;
  /** What counts next: one that does not wait, else the next of all. */
  next: RoadTime | null;
  /** The train or ferry one is on. */
  aboard: RoadTime | null;
};

/**
 * The times moved by how late it is. One that does not wait never moves. When to leave for it at the latest is when one has to be
 * there minus the way: until then it takes up the delay, after that it is missed. Without a known way nothing is claimed.
 * Waiting for a road to open takes up the delay too. What passed before the delay was told stays as it was.
 */
export function moved(day: RoadDay, choice: DayChoice, minute: number, position: Position | null): Moved {
  const since = choice.lateAt ?? Number.NEGATIVE_INFINITY;
  let delay = choice.late ?? 0;
  let lost: RoadTime | null = null;
  let shut: RoadTime | null = null;
  /** Beyond it, as the owner said. */
  const isBeyond = ({ alongMeters }: PlanTime) => position !== null && position.isSet && alongMeters !== null && position.km * 1000 > alongMeters;

  const times = day.times.map((time, place): RoadTime => {
    const same: RoadTime = { ...time, place, plannedAt: time.at, readyFrom: null, latest: null, leaveAt: null, isPast: time.at < minute, isLate: false, isLost: lost !== null, unsure: null };
    const isComing = since <= time.at;
    if (time.kind === 'FIXED' || (time.kind === 'CLOSES' && time.wayMinutes !== null)) {
      const from = time.leaveFrom === null ? undefined : day.times[time.leaveFrom];
      const readyFrom = from?.at ?? time.readyAt;
      const latest = !time.isRestOfRide ? latestFor(time) : day.route === null || position === null ? null : Math.floor(((time.beThereBy ?? time.at) - restOfWay(day.kind, day.route, position.km * 1000)) / 5) * 5;
      const one = { ...same, readyFrom, latest };
      if (lost !== null) return one;
      const isTooLate = delay > 0 && readyFrom !== null && latest !== null && readyFrom + delay > latest;
      if (time.kind === 'CLOSES') {
        if (isBeyond(time)) return { ...one, isPast: true };
        if (isComing && isTooLate) shut = one;
        return { ...one, leaveAt: readyFrom === null ? null : Math.min(readyFrom + delay, latest!) };
      }
      const isTooFar = time.isRestOfRide && position !== null && position.isFresh && latest !== null && minute > latest && minute <= time.at;
      if (isComing && (isTooLate || isTooFar)) {
        lost = { ...one, isLost: true };
        return lost;
      }
      if (isComing && delay > 0 && (latest === null || readyFrom === null)) one.unsure = delay;
      if (from !== undefined && latest !== null) one.leaveAt = Math.min(from.at + delay, latest);
      if (isComing) delay = 0;
      return one;
    }
    if (lost !== null) return same;
    if (time.kind === 'CLOSES') return { ...same, isPast: same.isPast || isBeyond(time) };
    if (time.kind === 'OPENS' && isComing) {
      delay = 0;
      shut = null;
      return { ...same, isPast: same.isPast || isBeyond(time) };
    }
    if (delay > 0 && time.at + delay < since) return { ...same, isPast: true };
    const at = time.at + delay;
    return { ...same, at, isLate: delay > 0, isPast: at < minute - 4 || (time.kind !== 'MOVING' && isBeyond(time)) };
  });

  const coming = times.filter((time) => !time.isPast);
  // what is aimed for on the way to one that does not wait counts less than that one
  const countsLess = (time: RoadTime) => time.kind === 'MOVING' || (time.kind === 'AIM' && coming.some((other) => other.place > time.place && other.leaveAt !== null));
  return {
    times, lost, shut: shut !== null && !times[(shut as RoadTime).place].isPast ? shut : null,
    next: coming.find((time) => !countsLess(time)) ?? coming[0] ?? null,
    aboard: times.findLast((time) => time.kind === 'FIXED' && time.isPast && time.arrivesAt !== null && time.arrivesAt > minute) ?? null,
  };
}
