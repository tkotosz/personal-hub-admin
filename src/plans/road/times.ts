import type { PlanTime } from '../api.ts';
import type { DayChoice, RoadDay } from './choices.ts';
import { knownPlaces, wentWithout } from './places.ts';
import { placeAt, restOfWay, type Anchor } from './way.ts';

/** The times of a day as they are at a minute of it, with what was chosen. */
export type RoadTime = PlanTime & {
  /** Its place in the times of the day. */
  place: number;
  /** When the plan has it; `at` is when it is now. */
  plannedAt: number;
  /** How late one goes on from it, also when it had passed before the delay was told. */
  lateBy: number;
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
 * Where one is, in whole kilometers: worked out from the known places (`places.ts`), the last of which is `known`.
 * `isThere`: at the end, as something says for sure. `isUnknown`: one could be there by now, and nothing says so; `km` is the last known
 * one then. `isSet`: reckoned from the kilometer that was set, and `isFresh`: set just now. `isLate`: the delay moves it.
 */
export type Position = { km: number; known: { km: number; at: number }; isThere: boolean; isUnknown: boolean; isSet: boolean; isFresh: boolean; isGuess: boolean; isLate: boolean; anchors: Anchor[] };
const FRESH_FOR = 30;

/** When to leave at the latest, in steps of 5 minutes for a longer way. Null when the way is not known. */
export function latestFor({ beThereBy, wayMinutes, at }: PlanTime): number | null {
  if (wayMinutes === null) return null;
  const latest = (beThereBy ?? at) - wayMinutes;
  return wayMinutes < 20 ? latest : Math.floor(latest / 5) * 5;
}

/** So near to the end one is there. */
const AT_THE_END = 500;

export function positionOf(day: RoadDay, choice: DayChoice, minute: number): Position {
  const { kind, route } = day;
  if (route === null) return { km: 0, known: { km: 0, at: 0 }, isThere: false, isUnknown: false, isSet: false, isFresh: false, isGuess: false, isLate: false, anchors: [] };
  const length = route.distanceMeters;
  const { places, isStuck } = knownPlaces(day, moved(day, choice, minute, null).times, choice);
  const last = places.at(-1)!;
  // after the last known place on at the pace of the day
  const anchors: Anchor[] = isStuck ? places : [...places, { along: length, at: last.at + restOfWay(kind, route, last.along) }];
  const passed = Math.max(0, places.findLastIndex((place) => place.at <= minute));
  const known = places[passed];
  const isAtEnd = (along: number) => along > length - AT_THE_END;
  const isThere = known.at <= minute && isAtEnd(known.along);
  const isUnknown = !isThere && known === last && !isStuck && minute > known.at && isAtEnd(placeAt(anchors, minute));
  const inKm = (along: number) => Math.round(along / 1000);
  return {
    // the last kilometer is only for those who are there
    km: isThere ? inKm(length) : isUnknown ? inKm(known.along) : Math.min(inKm(placeAt(anchors, minute)), Math.max(0, Math.floor((length - AT_THE_END) / 1000))),
    known: { km: inKm(known.along), at: known.at }, isThere, isUnknown, isSet: known.isSet === true, isFresh: known.isSet === true && minute - known.at <= FRESH_FOR, isGuess: known.isGuess === true,
    isLate: places.slice(passed).some((place) => place.isLate), anchors,
  };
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
 * Waiting for a road to open takes up the delay too. Nothing before one that is still made is later than it.
 * What passed before the delay was told stays as it was.
 */
export function moved(day: RoadDay, choice: DayChoice, minute: number, position: Position | null): Moved {
  const since = choice.lateAt ?? Number.NEGATIVE_INFINITY;
  let delay = choice.late ?? 0;
  let lost: RoadTime | null = null;
  let shut: RoadTime | null = null;
  /** Beyond it, as the owner said. */
  const isBeyond = ({ alongMeters }: PlanTime) => choice.km !== undefined && alongMeters !== null && choice.km * 1000 > alongMeters;

  const times = day.times.map((time, place): RoadTime => {
    const same: RoadTime = { ...time, place, plannedAt: time.at, lateBy: 0, readyFrom: null, latest: null, leaveAt: null, isPast: time.at < minute, isLate: false, isLost: lost !== null, unsure: null };
    const isComing = since <= time.at;
    if (time.kind === 'FIXED' || (time.kind === 'CLOSES' && time.wayMinutes !== null)) {
      const from = time.leaveFrom === null ? undefined : day.times[time.leaveFrom];
      const readyFrom = from?.at ?? time.readyAt;
      /** When to leave a kilometer for the end of the ride. */
      const latestFrom = (km: number) => (day.route === null ? null : Math.floor(((time.beThereBy ?? time.at) - restOfWay(day.kind, day.route, km * 1000)) / 5) * 5);
      const latest = !time.isRestOfRide ? latestFor(time) : position === null ? null : latestFrom(position.km);
      const one = { ...same, readyFrom, latest, lateBy: isComing || lost !== null ? 0 : delay };
      if (lost !== null) return one;
      const isTooLate = delay > 0 && readyFrom !== null && latest !== null && readyFrom + delay > latest;
      if (time.kind === 'CLOSES') {
        if (isBeyond(time)) return { ...one, isPast: true };
        if (isComing && isTooLate) shut = one;
        return { ...one, leaveAt: readyFrom === null ? null : Math.min(readyFrom + delay, latest!) };
      }
      const isTooFar = time.isRestOfRide && position !== null && latest !== null && ((position.isFresh && position.known.at > latestFrom(position.known.km)! && minute <= time.at) || wentWithout(day, place, choice));
      if ((isComing && isTooLate) || isTooFar) {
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
    if (delay > 0 && time.at + delay < since) return { ...same, isPast: true, lateBy: delay };
    const at = time.at + delay;
    return { ...same, at, lateBy: delay, isLate: delay > 0, isPast: at < minute - 4 || (time.kind !== 'MOVING' && isBeyond(time)) };
  });

  // whatever comes before a train one still makes is over by then
  let train: RoadTime | null = null;
  for (const time of times.toReversed()) {
    if (time.kind === 'FIXED' && !time.isLost) train = time;
    else if (train !== null && time.isLate) {
      time.at = Math.max(time.plannedAt, Math.min(time.at, train.at));
      time.lateBy = time.at - time.plannedAt;
      time.isLate = time.lateBy > 0;
      time.isPast ||= train.isPast || time.at < minute - 4;
    }
  }

  const coming = times.filter((time) => !time.isPast);
  // what is aimed for on the way to one that does not wait counts less than that one
  const countsLess = (time: RoadTime) => time.kind === 'MOVING' || (time.kind === 'AIM' && coming.some((other) => other.place > time.place && other.leaveAt !== null));
  return {
    times, lost, shut: shut !== null && !times[(shut as RoadTime).place].isPast ? shut : null,
    next: coming.find((time) => !countsLess(time)) ?? coming[0] ?? null,
    aboard: times.findLast((time) => time.kind === 'FIXED' && time.isPast && time.arrivesAt !== null && time.arrivesAt > minute && !wentWithout(day, time.place, choice)) ?? null,
  };
}
