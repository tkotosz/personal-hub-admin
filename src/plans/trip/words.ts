import type { Fact } from '@tkotosz/adventure-kit/ui';
import { addDays, count, listed, weekday } from '@tkotosz/adventure-kit/words';
import type { PlanDay, PlanNight, PlanRoute, PlanTime, PlanVersion, TripPlan, YearTrip } from '../api.ts';
import type { Trip, TripActivity, TripDay } from '../../trips/api.ts';
import { lossOf } from '../loss.ts';

/** How a plan is told, and what follows from what was chosen in it: pure, so unit-tested. */

/** A day as it is planned now: what the chosen version says, else what the day does. */
export type DayAsChosen = PlanDay & { way: PlanVersion | null };
export function asChosen(day: PlanDay): DayAsChosen {
  const way = day.versions[day.chosen] ?? null;
  return { ...day, way, title: way?.title ?? day.title, route: way?.route ?? day.route, night: way?.night ?? day.night, timesNote: way?.timesNote ?? day.timesNote };
}

/** What was done, as far as a plan shows it: the owner's trip, and what guests get of it. */
export type DoneDay = Pick<TripDay, 'number' | 'distanceMeters' | 'elevationGainMeters' | 'elevationLossMeters'> & { activities: Pick<TripActivity, 'route'>[] };
export type Done = Pick<Trip, 'text' | 'distanceMeters' | 'elevationGainMeters' | 'elevationLossMeters'> & { days: DoneDay[] };

/** Whether anything is planned for it at all. */
export const isEmpty = ({ trip, days }: TripPlan): boolean => trip.plan === null && days.every((day) => day.version === 0);

/** 530 → `8:50`, also for the hours after midnight. */
export const clock = (minutes: number): string => `${Math.floor(minutes / 60) % 24}:${String(Math.round(minutes) % 60).padStart(2, '0')}`;
/** 190 → `3 h 10 min` */
export function lasting(minutes: number): string {
  const [hours, rest] = [Math.floor(minutes / 60), Math.round(minutes % 60)];
  return [hours > 0 && `${hours} h`, (rest > 0 || hours === 0) && `${rest} min`].filter(Boolean).join(' ');
}
/** To ten meters: a plan does not know it better. */
export const climbText = (meters: number): string => `${count(Math.round(meters / 10) * 10)} m`;

/** How far down, as `climbText`; null where there is nothing to say. */
export const downText = (meters: number | null): string | null => (meters === null || Math.round(meters / 10) === 0 ? null : climbText(meters));

/** How far up, and beside it how far down. What there is none of says nothing. */
export function climbFacts(climbMeters: number, lossMeters: number | null): Fact[] {
  const down = downText(lossMeters);
  if (climbMeters === 0) return down === null ? [] : [{ number: down, text: 'down' }];
  return [down === null ? { number: climbText(climbMeters), text: 'climb' } : { number: climbText(climbMeters), text: 'up and down', down }];
}

/** With a full stop, so that another one can follow it. */
export const sentence = (text: string): string => (/[.!?…:]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

const monthOf = (day: string) => new Date(`${day}T00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
/** `12 June` */
export const dateText = (day: string): string => `${Number(day.slice(8))} ${monthOf(day)}`;
/** `2027 February 6–7`; over two months `2027 February 27 – March 2`, over two years each with its own. */
function periodText(from: string, to: string): string {
  const inYear = (day: string) => `${monthOf(day)} ${Number(day.slice(8))}`;
  const first = `${from.slice(0, 4)} ${inYear(from)}`;
  if (from === to) return first;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${first}–${Number(to.slice(8))}`;
  return `${first} – ${from.slice(0, 4) === to.slice(0, 4) ? '' : `${to.slice(0, 4)} `}${inYear(to)}`;
}
const STATES = { PLANNED: 'Planned', ONGOING: 'Under way', FINISHED: 'Finished' };
/** When a trip is, and how sure that is: `Planned: 2027 February 6–7`. */
export const whenText = ({ from, to, state, plan }: Pick<YearTrip, 'from' | 'to' | 'state' | 'plan'>): string =>
  `${state === 'PLANNED' && plan?.areDatesSettled === false ? 'Perhaps' : STATES[state]}: ${periodText(from, to)}`;

/** `Saturday 12 June` */
export const dayText = (day: string): string => `${weekday(day)} ${dateText(day)}`;

/** The dates of days of a trip by their numbers: `4 to 7 May`, `30 July and 2 August`. Two in a row are named alone. */
export function datesText(first: string, numbers: number[]): string {
  const runs: number[][] = [];
  for (const number of numbers.toSorted((a, b) => a - b)) {
    if (runs.at(-1)?.at(-1) === number - 1) runs.at(-1)!.push(number);
    else runs.push([number]);
  }
  const months: { name: string; dates: string[] }[] = [];
  const add = (from: string, to: string) => {
    const name = monthOf(to);
    const text = from === to ? String(Number(to.slice(8))) : `${monthOf(from) === name ? Number(from.slice(8)) : dateText(from)} to ${Number(to.slice(8))}`;
    if (months.at(-1)?.name === name) months.at(-1)!.dates.push(text);
    else months.push({ name, dates: [text] });
  };
  const dayOf = (number: number) => addDays(first, number - 1);
  for (const run of runs) {
    if (run.length > 2) add(dayOf(run[0]), dayOf(run.at(-1)!));
    else for (const number of run) add(dayOf(number), dayOf(number));
  }
  return listed(months.map(({ name, dates }) => `${listed(dates)} ${name}`));
}

/** The latest one can leave for a time that does not wait; null when the way there is not known. Far ones to five minutes. */
export function latestLeave({ beThereBy, wayMinutes }: PlanTime): number | null {
  if (beThereBy === null || wayMinutes === null) return null;
  return wayMinutes < 20 ? beThereBy - wayMinutes : Math.floor((beThereBy - wayMinutes) / 5) * 5;
}

/** When one has to be there and leave, as far as it says more than the time itself. */
export function neededText(time: PlanTime): string | null {
  const { beThereBy, at, leaveFrom } = time;
  if (beThereBy === null) return null;
  const latest = latestLeave(time);
  if (latest !== null && leaveFrom !== null) return `be there by ${clock(beThereBy)}, leave at ${clock(latest)} at the latest`;
  return at - beThereBy > 10 ? `be there by ${clock(beThereBy)}` : null;
}

/** What is not sure about a time; null when nothing says so. */
export function doubtText({ source, doubt }: PlanTime, year: string): string | null {
  if (source === null) return doubt === null ? null : `Not sure: ${doubt}`;
  return `${doubt === null ? `For ${year} not confirmed` : 'Not confirmed'}: ${source}${doubt === null ? '' : `. ${doubt}`}`;
}

/** A way in a few words: `42 km, 560 m up and 480 m down`. */
export const routeText = (route: Pick<PlanRoute, 'distanceMeters' | 'climbMeters' | 'alongMeters' | 'heights'>): string => lengthText(route.distanceMeters, route.climbMeters, lossOf(route));
export function lengthText(distanceMeters: number, climbMeters: number, lossMeters: number | null): string {
  const down = downText(lossMeters);
  return listed([...(distanceMeters > 0 ? [`${count(distanceMeters / 1000)} km`] : []), ...(climbMeters > 0 ? [`${climbText(climbMeters)} up`] : []), ...(down === null ? [] : [`${down} down`])]);
}

/** `Booked · open April to October` */
export function nightText({ isBooked, season }: PlanNight): string {
  const text = [isBooked && 'booked', season !== null && `open ${season}`].filter(Boolean).join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
/** A night with a roof, as its name says; else a tent is drawn. */
export const isRoof = ({ name }: PlanNight): boolean => /room|hotel|hostel|hut|apartment|pension|guest ?house|\bbed\b/i.test(name);

/** The other days of the trip that change with a version of this one: one that got shorter may have lost some. */
export const changesToo = ({ number, versions }: PlanDay, { from, to }: { from: string; to: string }): string | null => {
  const others = [...new Set(versions.flatMap((way) => way.goesWith.map((pair) => pair.day)))].filter((other) => other !== number && addDays(from, other - 1) <= to);
  return others.length === 0 ? null : datesText(from, others);
};
/** What a day without a title is called. */
export const untitled = (isOver: boolean): string => (isOver ? 'Nothing planned' : 'Nothing planned yet');

/** More than half of the way to white: every second day on the map. */
export const lighterOf = (color: string): string => `rgb(${[1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)).map((part) => Math.round(part + (255 - part) * 0.55)).join(', ')})`;
