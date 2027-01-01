import type { PlanTime, PlanTown } from '../api.ts';
import type { DayChoice, RoadDay } from './choices.ts';
import type { RoadTime } from './times.ts';
import { restOfWay, type Anchor } from './way.ts';

/** Where one is known to be when: what the times of a day say of its way, and the kilometer the owner set. */

/** When a day starts that has no time for it. */
const USUAL_START = 510;
/** Few begin a ride after it, and what is fixed after it is behind the ride. */
const EVENING = 1080;
/** Nobody is on the way any more. */
const NIGHT = 1320;

/** A time one leaves at. */
export const LEAVES = /^(leave|start)\b/i;
/** Leave for Copperton: the town is where the way goes. */
const GOAL = /^(?:Leave|Start)\b.*\bfor (\p{Lu}[\p{L}-]+)/u;
const BY_CAR = /\bby (car|bus|train)\b/i;
const MEAL = /\b(breakfast|coffee|lunch)\b/i;
const SUPPER = /\b(dinner|supper)\b/i;
const LODGING = /\b(camp|hut\b|hotel|hostel|room)/i;
const HOME = /\bhome\b/i;
/** Train home – Copperton is not one to home. */
const FROM_HOME = /\bhome\s*[–-]/i;
const BOAT = /\b(ferry|boat)\b/i;
const TRAIN = /\b(train|bus)\b/i;

const isLeaving = ({ what }: PlanTime) => LEAVES.test(what) && !BY_CAR.test(what);
/** A train, or a boat with a time of arrival. */
const isRidden = ({ kind, arrivesAt, what }: PlanTime) => kind === 'FIXED' && (arrivesAt !== null || TRAIN.test(what));
const arrivalOf = ({ at, arrivesAt }: PlanTime) => arrivesAt ?? at;
const isNamed = (what: string, name: string) => new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu').test(what);

const paceOf = ({ kind, route }: RoadDay, from: number, to: number) => restOfWay(kind, route!, from) - restOfWay(kind, route!, to);
/** Whether one can be at a place by its time, a quarter faster than usual. */
const canBe = (day: RoadDay, from: Anchor, to: Anchor) => to.along <= from.along || paceOf(day, from.along, to.along) * 0.75 <= to.at - from.at;

/** The kilometer of each time in meters: its own, or that of the town a boat is named after. Nobody has to be at a road when it closes. */
function alongOf({ times, route }: RoadDay): (number | null)[] {
  let last = 1;
  return times.map(({ kind, what, alongMeters, isRestOfRide }) => {
    if (kind === 'CLOSES' || isRestOfRide) return null;
    const along = alongMeters ?? (kind === 'FIXED' && BOAT.test(what) ? route!.towns.find((town) => town.alongMeters >= last && isNamed(what, town.name))?.alongMeters : null) ?? null;
    last = Math.max(last, along ?? 0);
    return along;
  });
}

/** A town this near to the start or the end of the way is the one it starts or ends in. */
const NEAR = 2000;
const startTown = ({ route }: RoadDay): PlanTown | undefined => route!.towns.find(({ alongMeters }) => alongMeters <= NEAR);
const endTown = ({ route }: RoadDay): PlanTown | undefined => route!.towns.findLast(({ alongMeters }) => alongMeters >= route!.distanceMeters - NEAR);
const names = ({ what }: PlanTime, town: PlanTown | undefined) => town !== undefined && isNamed(what, town.name);

/** Whether a train goes before the way: what the plan says of it, null when it says nothing. */
function isSurelyBefore(day: RoadDay, along: (number | null)[], i: number): boolean | null {
  const time = day.times[i];
  const [before, after] = [day.times.slice(0, i), day.times.slice(i + 1)];
  if (time.isRestOfRide || along.slice(0, i).some((km) => km !== null)) return false;
  if (along.slice(i + 1).some((km) => km !== null)) return true;
  if (HOME.test(time.what)) return FROM_HOME.test(time.what);
  const [isFromStart, isFromEnd] = [names(time, startTown(day)), names(time, endTown(day))];
  if (isFromStart !== isFromEnd) return isFromStart;
  const whole = paceOf(day, 0, day.route!.distanceMeters);
  // the way to the train takes as long as the way of the day: it is that one
  if (before.some(isLeaving) && time.wayMinutes !== null && time.wayMinutes >= whole * 0.75 && time.wayMinutes <= whole * 1.5) return false;
  return !before.some(isLeaving) && after.some(isLeaving) ? true : null;
}

/** The last of the trains before the way, -1 without one. Where the plan does not say it, the way is on the side of the train where there is time for it; on both, where there is more. */
function lastTrainBefore(day: RoadDay, along: (number | null)[]): number {
  const surely = day.times.map((time, i) => (isRidden(time) && along[i] === null ? isSurelyBefore(day, along, i) : null));
  let last = surely.lastIndexOf(true);
  const isTimeFor = (from: number, to: number) => canBe(day, { along: 0, at: from }, { along: day.route!.distanceMeters, at: to });
  /** From when on there is time for the way. */
  let [free, hasLeft] = [last < 0 ? USUAL_START : arrivalOf(day.times[last]), false];
  for (const [i, time] of day.times.entries()) {
    if (i <= last) continue;
    if (isLeaving(time) && !hasLeft) [free, hasLeft] = [time.at, true];
    if (!isRidden(time) || along[i] !== null) continue;
    const [fitsBefore, fitsAfter] = [isTimeFor(free, time.at), isTimeFor(arrivalOf(time), NIGHT)];
    const isAfterTrain = surely[i] ?? (fitsBefore === fitsAfter ? time.at - free < EVENING - arrivalOf(time) : fitsAfter);
    if (!isAfterTrain) break;
    [last, free, hasLeft] = [i, arrivalOf(time), false];
  }
  return last;
}

/** How a day goes: the time its way begins at, the kilometers of its times, and the first time that is behind the way. Null when no time says it. */
type Shape = { start: number | null; along: (number | null)[]; end: number | null };

function shapeOf(day: RoadDay): Shape {
  const { times, route, night, endsThere } = day;
  const along = alongOf(day);
  const length = route!.distanceMeters;
  const train = lastTrainBefore(day, along);
  const isPlace = ({ kind }: PlanTime) => kind === 'MOVING' || kind === 'FIXED';

  /** In the town the way goes to. Where the plan has an arrival it is that one: one may land there, and ride on. */
  const isInTown = (i: number) => {
    const goal = times.slice(0, i).map(({ what }) => GOAL.exec(what)?.[1]).find((name) => name !== undefined);
    return !endsThere && ((names(times[i], endTown(day)) && !names(times[i], startTown(day))) || (goal !== undefined && isNamed(times[i].what, goal)));
  };

  /** Whether one is at the end of the way by this time, coming from a place. */
  const isBehind = (i: number, from: Anchor): boolean => {
    const time = times[i];
    if (time.isRestOfRide) return true;
    if (!isPlace(time) || LEAVES.test(time.what) || MEAL.test(time.what)) return false;
    const isToHome = HOME.test(time.what) && !FROM_HOME.test(time.what);
    if (isToHome && isRidden(time)) return true;
    if (!canBe(day, from, { along: length, at: time.at })) return false;
    if (isRidden(time)) return !BOAT.test(time.what) || !times.slice(i + 1).some(({ what }) => LODGING.test(what));
    if (isToHome || isInTown(i) || (night !== null && isNamed(time.what, night.name))) return true;
    if (LODGING.test(time.what) && endsThere) return true;
    return time.at >= EVENING && !BOAT.test(time.what) && (LODGING.test(time.what) || SUPPER.test(time.what) || time.kind === 'FIXED');
  };

  const first = along.findIndex((km) => km !== null && km > 0);
  /** Where the way may begin: after the last train before it, and before its first kilometer. */
  const places = times.map((_, i) => i).slice(train + 1, first < 0 ? undefined : first).filter((i) => isPlace(times[i]));
  const from = { along: 0, at: train < 0 ? USUAL_START : arrivalOf(times[train]) };
  const start =
    places.findLast((i) => along[i] === 0) ??
    places.find((i) => isLeaving(times[i])) ??
    (first < 0
      ? places.find((i) => !isRidden(times[i]) && !MEAL.test(times[i].what) && !SUPPER.test(times[i].what) && !isBehind(i, from))
      : places.findLast((i) => !MEAL.test(times[i].what) && canBe(day, { along: 0, at: times[i].at }, { along: along[first]!, at: times[first].at }))) ??
    (train < 0 ? null : train);

  const last = along.findLastIndex((km) => km !== null && km > 0);
  const known = last >= 0 ? { along: along[last]!, at: arrivalOf(times[last]) } : start === null ? from : { along: 0, at: arrivalOf(times[start]) };
  const end = times.findIndex((_, i) => i > Math.max(last, start ?? -1, train) && ((endsThere && i === times.length - 1) || isBehind(i, known)));
  return { start, along, end: end < 0 ? null : end };
}

/** A place with the minute one is there. `isGuess`: no time says when the day starts. */
export type Place = Anchor & { isSet?: boolean; isLate?: boolean; isGuess?: boolean };

/**
 * The known places of a day, both rising: the start of its way, its times at a kilometer, and its end at each time behind it. The
 * kilometer that was set takes the place of all before it, and of those one can't be at by then. `isStuck`: a train or boat was
 * missed there, so nobody is further by the plan.
 */
export function knownPlaces(day: RoadDay, times: RoadTime[], { late = 0, km, kmAt = 0 }: DayChoice): { places: Place[]; isStuck: boolean } {
  const length = day.route!.distanceMeters;
  const { start, along, end } = shapeOf(day);
  const places: Place[] = [];
  const add = (place: Place) => {
    const last = places.at(-1);
    if (last === undefined || place.along >= last.along) places.push({ ...place, at: Math.max(place.at, last?.at ?? place.at) });
  };
  const momentOf = ({ kind, at, plannedAt, lateBy }: RoadTime) => (kind === 'FIXED' ? at : plannedAt + lateBy);
  const isLost = (i: number) => times[i].isLost;
  /** A time at a place; a boat is there until it arrives, and one goes on from there as late as one is. */
  const stay = (place: number, time: RoadTime) => {
    if (time.kind !== 'FIXED') return add({ along: place, at: momentOf(time), isLate: time.lateBy > 0 });
    add({ along: place, at: time.at });
    add({ along: place, at: (time.arrivesAt ?? time.at) + time.lateBy, isLate: time.lateBy > 0 });
  };

  const first = along.findIndex((meters) => meters !== null);
  if (start !== null) {
    const time = times[start];
    add({ along: 0, at: (time.arrivesAt ?? time.plannedAt) + time.lateBy, isLate: time.lateBy > 0 });
  } else if (first >= 0) add({ along: 0, at: momentOf(times[first]) - paceOf(day, 0, along[first]!), isLate: times[first].lateBy > 0 });
  else {
    const by = end === null ? Number.POSITIVE_INFINITY : (times[end].beThereBy ?? times[end].at) - paceOf(day, 0, length);
    add({ along: 0, at: Math.min(USUAL_START, by) + late, isLate: late > 0, isGuess: true });
  }

  let isStuck = start !== null && isLost(start);
  for (const [i, time] of times.entries()) {
    if (isStuck || i <= (start ?? -1)) continue;
    const isBehind = end !== null && i >= end;
    if (isLost(i)) {
      isStuck = !isBehind;
      if (along[i] !== null) add({ along: along[i]!, at: time.at });
      break;
    }
    if (isBehind) {
      if (time.beThereBy !== null && time.kind === 'FIXED') add({ along: length, at: time.beThereBy });
      add({ along: length, at: momentOf(time), isLate: time.lateBy > 0 && time.kind !== 'FIXED' });
    } else if (along[i] !== null) {
      stay(along[i]!, time);
      const here = places.at(-1)!;
      if (day.endsThere && i === times.length - 1) add({ ...here, along: length, at: here.at + paceOf(day, here.along, length) });
    }
  }
  if (km === undefined) return { places, isStuck };
  // the slider has whole kilometers, so the last one is the end
  const set: Place = { along: km * 1000 > length - 1000 ? length : km * 1000, at: kmAt, isSet: true };
  const later = places.filter((place) => place.at > set.at && place.along >= set.along && canBe(day, set, place));
  return { places: [set, ...later], isStuck: isStuck && later.length > 0 };
}

/** Whether the train at the end of the ride went without the owner, by the kilometer they set. */
export function wentWithout(day: RoadDay, place: number, { km, kmAt = 0 }: DayChoice): boolean {
  if (km === undefined || day.route === null) return false;
  const { end } = shapeOf(day);
  const length = day.route.distanceMeters;
  return end !== null && place >= end && km * 1000 <= length - 1000 && !canBe(day, { along: km * 1000, at: kmAt }, { along: length, at: day.times[place].at });
}
