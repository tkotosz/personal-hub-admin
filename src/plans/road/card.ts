import { count } from '@tkotosz/adventure-kit/words';
import type { PlanTime } from '../api.ts';
import type { DayChoice, RoadDay } from './choices.ts';
import { LEAVES } from './places.ts';
import { latestFor, type Moved, type Position, type RoadTime } from './times.ts';
import { restOfWay } from './way.ts';
import { capital, clock, duration, soon, sourceText } from './words.ts';

/** What a button of the card does. */
export type CardAction =
  | { kind: 'call'; phone: string; isMain?: boolean }
  | { kind: 'take'; version: number; label: string }
  | { kind: 'ways'; label: string }
  | { kind: 'late'; minutes: number; label: string }
  | { kind: 'left'; what: string; label: string };
/** The one thing to know now. `lines` are rich texts. */
export type RoadCard = { label: string | null; big: string | null; what: string; lines: string[]; actions: CardAction[]; isBad: boolean };

export type CardInput = { day: RoadDay; tomorrow: RoadDay | undefined; minute: number; choice: DayChoice; position: Position; moved: Moved; sunset: number | null };
/** A longer way is not asked about: one left long before. */
const ASKED_UP_TO = 150;

const bold = (minute: number): string => `**${clock(minute)}**`;
const sentence = (text: string | null): string => (text === null ? '' : `${text.replace(/[.\s]+$/, '')}.`);

export function cardOf({ day, tomorrow, minute, choice, position, moved, sunset }: CardInput): RoadCard {
  const { next, lost, shut, aboard } = moved;
  const card = (label: string | null, big: string | null, what: string, lines: (string | null)[], actions: CardAction[] = [], isBad = false): RoadCard => ({
    label, big, what, lines: lines.filter((line): line is string => line !== null && line !== ''), actions, isBad,
  });
  const call = (phone: string | null, isMain = false): CardAction[] => (phone === null ? [] : [{ kind: 'call', phone, isMain }]);
  const ways: CardAction[] = day.backup !== null ? [{ kind: 'ways', label: 'The way around' }] : day.otherWays.length > 0 ? [{ kind: 'ways', label: 'Another way' }] : [];
  const source = (time: PlanTime) => sourceText(time, day.day.slice(0, 4));
  const because = ({ why }: PlanTime) => (why === null ? '' : ` (${why.replace(/\.$/, '')})`);
  const left = Math.max(0, (day.route?.distanceMeters ?? 0) / 1000 - position.km);
  const rest = day.route === null ? 0 : restOfWay(day.kind, day.route, position.km * 1000);
  const toGo = `${count(left)} km to go, about ${duration(rest)}`;
  const by = (time: PlanTime) => time.beThereBy ?? time.at;

  if (lost !== null) {
    const again = day.versions.findIndex((version) => version.times.some((time) => isLater(time, lost, minute)));
    const later = day.versions[again]?.times.find((time) => isLater(time, lost, minute));
    const tooLate = lost.isRestOfRide
      ? `${toGo}: you had to leave here by ${clock(lost.latest!)}`
      : minute > lost.latest!
        ? `You had to leave by ${clock(lost.latest!)}`
        : `If you leave at ${clock(lost.readyFrom! + (choice.late ?? 0))}: ${clock(lost.latest!)} is the latest`;
    const now =
      later === undefined
        ? (lost.ifMissed ?? 'Nothing was planned for this.')
        : later.doubt !== null
          ? `Perhaps at ${bold(later.at)}${later.source === null ? '' : ` (${later.source})`}: call first. ${later.doubt}`
          : `The next one is at ${bold(later.at)}${later.source === null ? '' : ` (${later.source})`}.`;
    const isUnsure = later !== undefined && later.doubt !== null;
    return card(
      'Too late for this one', clock(lost.at), lost.what, [`${tooLate}, to be there by ${clock(by(lost))}${because(lost)}.`, now, later === undefined ? source(lost) : null],
      [
        ...(isUnsure ? call(lost.phone, true) : []),
        ...(later === undefined ? [] : [{ kind: 'take', version: again, label: `${isUnsure ? 'Plan with' : 'Take'} the ${clock(later.at)}` } as const]),
        ...ways,
        ...(isUnsure ? [] : call(lost.phone)),
        ...(lost.isRestOfRide ? [] : [{ kind: 'late', minutes: 0, label: 'We made it' } as const]),
      ],
      true,
    );
  }

  /** When to leave for one that does not wait, or whether one is on the way. */
  const leaving = (time: RoadTime): { lines: string[]; actions: CardAction[] } => {
    const { leaveAt, latest, readyFrom } = time;
    const there = `Be there by ${bold(by(time))}${because(time)}, ${soon(by(time) - minute)}.`;
    const isStillHere = time.leaveFrom !== null && !moved.times[time.leaveFrom].isPast;
    if (leaveAt === null || latest === null) {
      const question = time.unsure === null ? '' : `${time.unsure} minutes late: can you still be there?${time.ifMissed === null ? '' : ` If not: ${time.ifMissed}`}`;
      return { lines: [there, question], actions: [] };
    }
    if (minute <= latest && isStillHere) {
      return { lines: [`Leave by ${bold(leaveAt)}${leaveAt < latest ? `, at the latest ${clock(latest)}` : ', not later'}. ${capital(soon(leaveAt - minute))}.`, `${duration(time.wayMinutes!)} on the way, be there by ${clock(by(time))}${because(time)}.`], actions: [] };
    }
    if (minute <= latest) return { lines: [there, `Not left yet? ${clock(latest)} is the latest.`], actions: [] };
    if (time.wayMinutes! > ASKED_UP_TO || choice.onTheWay === time.what) return { lines: [there], actions: [] };
    return {
      lines: [`The latest time to leave was ${bold(latest)}. Are you on the way?`],
      actions: [
        { kind: 'left', what: time.what, label: 'Yes, on the way' },
        { kind: 'late', minutes: minute - readyFrom!, label: 'No, still here' },
      ],
    };
  };

  /** What is left of the ride before one that is at its end. */
  const toTheEnd = ({ latest }: RoadTime): string => {
    if (latest === null || position.isThere) return '';
    // the latest time is rounded, and where one is, too
    if (minute > latest + 10) return `${toGo} from the kilometer below, and the latest time to leave there was ${bold(latest)}. Slide to where you are.`;
    if (minute > latest) return `${toGo}, if you are at the kilometer below.`;
    return `${toGo}: leave here by ${bold(latest)} at the latest${position.isFresh ? '' : ', if you are at the kilometer below'}.`;
  };

  if (shut !== null) {
    const open = day.versions.findIndex((version, i) => i !== day.picked && version.times.some((time) => time.kind === 'OPENS' && time.at > minute));
    return card(
      'This road closes', clock(shut.at), shut.what, [`If you leave at ${clock(shut.readyFrom! + (choice.late ?? 0))} it is closed when you get there: ${clock(shut.latest!)} is the latest.`, shut.ifMissed, source(shut)],
      [...(open < 0 ? [] : [{ kind: 'take', version: open, label: day.versions[open].name } as const]), ...ways, ...call(shut.phone)],
    );
  }
  if (next?.kind === 'CLOSES') {
    const { lines, actions } = next.wayMinutes === null ? { lines: [next.note ?? '', `${capital(soon(next.at - minute))}.`], actions: [] } : leaving(next);
    return card('This road closes', clock(next.at), next.what, [...lines, source(next)], [...actions, ...call(next.phone)]);
  }
  if (next?.kind === 'OPENS' && minute < next.at) {
    const closing = day.times.slice(0, next.place).findLast((time) => time.kind === 'CLOSES');
    const isClosed = closing === undefined || minute >= closing.at;
    return card('This road is closed until', clock(next.at), next.what, [next.note, isClosed ? `Nothing to hurry for: it opens ${soon(next.at - minute)}.` : `${capital(soon(next.at - minute))}.`, source(next)], call(next.phone));
  }
  if (next?.kind === 'AIM') {
    const note = sentence(next.note);
    const late = next.at - next.plannedAt;
    return card('You aim for', clock(next.plannedAt), next.what, [late > 0 ? `**At ${clock(next.at)} by now, ${late} minutes later.** ${note}` : `${note} ${capital(soon(next.at - minute))}.`.trim()]);
  }
  if (next?.kind === 'FIXED') {
    const { lines, actions } = next.isRestOfRide ? { lines: [`Be there by ${bold(by(next))}${because(next)}.`, toTheEnd(next)], actions: [] } : leaving(next);
    return card('Next fixed time', clock(next.at), next.what, [...lines, source(next)], [...actions, ...call(next.phone)]);
  }
  if (next !== null) return card('Next', clock(next.at), next.what, [`${capital(soon(next.at - minute))}.`, [next.stay, next.note].filter(Boolean).join(' · '), source(next)], call(next.phone));
  if (aboard !== null) {
    const arrival = aboard.arrivesAt!;
    return card('On the way', clock(arrival), aboard.what.replace(/, arrives.*/, ''), [arrival >= 1440 && minute < 1440 ? 'Arrives tomorrow.' : `Arrives ${soon(arrival - minute)}.`]);
  }

  const then = tomorrow === undefined || (tomorrow.brief ?? tomorrow.title) === null ? null : `Tomorrow: ${tomorrow.brief ?? tomorrow.title}`;
  const isMoving = day.kind === 'RIDE' || day.kind === 'HIKE' || day.kind === 'TRAVEL';
  const hasTimes = moved.times.length > 0;
  // a day of travel without times says nothing of its way
  if (!isMoving || (day.kind === 'TRAVEL' && !hasTimes) || day.route === null || day.route.distanceMeters === 0) {
    const last = moved.times.at(-1);
    const isThere = day.kind === 'TRAVEL' && last !== undefined && !LEAVES.test(last.what);
    return card(null, null, !hasTimes ? 'Nothing fixed today.' : isThere ? 'You are there.' : 'Nothing else today.', [then]);
  }
  if (position.isThere) return card(null, null, day.kind === 'TRAVEL' ? 'You are there.' : 'You are there. Nothing else today.', [then]);
  const moving = day.kind === 'HIKE' ? 'walking' : 'riding';
  if (position.isUnknown) {
    const from = position.km === 0 ? `The whole way is ${count(left)} km` : `From km ${position.km}, ${position.isSet ? `where you were at ${clock(position.known.at)}` : 'the last one known'}, it is ${count(left)} km`;
    return card('By the plan', null, 'By now you could be there', [`Are you? Slide to where you are, below. ${from}, about ${duration(rest)} of ${moving}.`, day.night === null ? null : `Tonight: ${day.night.name}`], call(day.night?.phone ?? null));
  }
  return card(
    position.isSet ? 'To go' : 'By the plan', `${count(left)} km`, day.night === null ? 'No fixed time today' : `Tonight: ${day.night.name}`,
    [`About ${duration(rest)} of ${moving} left, without long stops: there at ${clock(minute + rest)} at the earliest.${sunset === null ? '' : ` Sunset ${clock(sunset)}.`}`],
    call(day.night?.phone ?? null),
  );
}

/** The same one later that day, which can still be reached. */
const isLater = (time: PlanTime, lost: RoadTime, minute: number): boolean => time.what === lost.what && time.at > lost.at && (latestFor(time) ?? time.beThereBy ?? time.at) > minute;
