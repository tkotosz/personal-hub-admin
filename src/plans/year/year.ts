import { decoded, type Coordinate } from '@tkotosz/adventure-kit/map';
import { addDays, count, countdown, counted, daysBetween, listed, mondayOf } from '@tkotosz/adventure-kit/words';
import type { PlanPeriod, PlanTodo, TripPlanHead, TripYear, YearTrip } from '../api.ts';
import { colorOf } from '../color.ts';
import { holidaysOf } from './holidays.ts';

/** What the year page counts and says: without React, so unit-tested. Days are `2027-05-04`, and `today` is always given. */

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (day: string): string => MONTHS[Number(day.slice(5, 7)) - 1];
const dateOf = (day: string): number => Number(day.slice(8));

/** `3 May` */
export const dayText = (day: string): string => `${dateOf(day)} ${monthOf(day)}`;
const shortText = (day: string): string => `${dateOf(day)} ${monthOf(day).slice(0, 3)}`;
/** `10 to 20 June`, `30 April to 3 May` */
export function spanText(from: string, to: string): string {
  if (from === to) return dayText(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${dateOf(from)} to ${dayText(to)}` : `${dayText(from)} to ${dayText(to)}`;
}

/** Days in order, those in a row together: `11 and 14 to 18 June`, `3 May, 9 and 12 July`. */
export function datesText(days: string[]): string {
  const runs: string[][] = [];
  for (const day of days) {
    const run = runs.at(-1);
    if (run !== undefined && addDays(run.at(-1)!, 1) === day) run.push(day);
    else runs.push([day]);
  }
  const months: { month: string; parts: string[] }[] = [];
  const add = (month: string, ...parts: string[]) => {
    const last = months.at(-1);
    if (last?.month === month) last.parts.push(...parts);
    else months.push({ month, parts });
  };
  for (const run of runs) {
    const [first, last] = [run[0], run.at(-1)!];
    if (run.length < 3) for (const day of run) add(monthOf(day), String(dateOf(day)));
    else if (monthOf(first) === monthOf(last)) add(monthOf(first), `${dateOf(first)} to ${dateOf(last)}`);
    else add(monthOf(last), `${dayText(first)} to ${dateOf(last)}`);
  }
  return months.map(({ month, parts }) => `${listed(parts)} ${month}`).join(', ');
}

/** When a trip is, in the list: large and small. */
export function whenOf({ from, to, plan }: YearTrip): { large: string; small: string } {
  const perhaps = plan?.areDatesSettled === false ? ', perhaps' : '';
  if (from.slice(0, 7) !== to.slice(0, 7)) return { large: shortText(from), small: `to ${shortText(to)}${perhaps}` };
  return { large: from === to ? String(dateOf(from)) : `${dateOf(from)} – ${dateOf(to)}`, small: `${monthOf(from)}${perhaps}` };
}

// ---- trips ----

/** A trip's color. */
export const tripColor = ({ id, plan }: Pick<YearTrip, 'id' | 'plan'>): string => colorOf(plan?.color, id);

export const isOver = ({ to }: Pick<YearTrip, 'to'>, today: string): boolean => to < today;

/** The days of a trip with these numbers; one that got shorter may still have numbers of days it lost. */
const daysOf = ({ from, to }: YearTrip, numbers: number[]): string[] => numbers.toSorted((a, b) => a - b).map((number) => addDays(from, number - 1)).filter((day) => day <= to);
export const daysOffOf = (trip: YearTrip): string[] => daysOf(trip, trip.plan?.daysOff ?? []);
/** Only those in the year: a trip may go into the next one. */
export const daysOffIn = ({ year, trips }: TripYear): string[] => trips.flatMap(daysOffOf).filter((day) => day.startsWith(`${year}-`));

/** The other dates a trip can be moved to: none once it has begun, and none that have begun themselves. */
export const otherDatesOf = ({ from, plan }: Pick<YearTrip, 'from' | 'plan'>, today: string): PlanPeriod[] => (from > today ? (plan?.otherDates ?? []).filter((other) => other.from >= today) : []);

/** Rounded as one says it: to hundreds from 1000 on, to tens below. Null while no trip has a way. */
export function roughKilometers(trips: YearTrip[]): string | null {
  const km = trips.reduce((sum, trip) => sum + trip.distanceMeters, 0) / 1000;
  if (km === 0) return null;
  const step = km >= 1000 ? 100 : 10;
  return `${count(Math.round(km / step) * step)} km`;
}

/** The trip that is on, or the next one, and how that is said. */
export function nextOf(trips: YearTrip[], today: string): { trip: YearTrip; words: string; isOn: boolean } | null {
  const trip = trips.find((one) => !isOver(one, today));
  if (trip === undefined) return null;
  if (trip.from <= today) return { trip, isOn: true, words: `Under way, day ${daysBetween(trip.from, today) + 1} of ${daysBetween(trip.from, trip.to) + 1}` };
  return { trip, isOn: false, words: `Next, ${timeTo(trip.from, today)}` };
}
/** `tomorrow`, `in 9 days`, `in 17 weeks` */
export function timeTo(day: string, today: string): string {
  const days = daysBetween(today, day);
  return days < 14 ? countdown(day, today) : `in ${Math.round(days / 7)} weeks`;
}

// ---- days off ----

/** `1 day left for the rest of the year.` */
export function leftText(allowance: number, off: number): string {
  const left = allowance - off;
  return left < 0 ? `That is ${counted(-left, 'day', 'days')} more than you have.` : `${left === 0 ? 'No day' : counted(left, 'day', 'days')} left for the rest of the year.`;
}

/**
 * What Christmas would take: the working days from the Monday before it, or from Christmas Eve when that is on a weekend, to
 * the end of the year, without those that are off already. Null when that is none.
 */
export function christmasText(year: number, off: string[]): string | null {
  const [eve, end] = [`${year}-12-24`, `${year}-12-31`];
  const from = isWeekend(eve) ? eve : mondayOf(eve);
  const holidays = holidaysOf(year);
  const working = Array.from({ length: daysBetween(from, end) + 1 }, (_, i) => addDays(from, i)).filter((day) => !isWeekend(day) && !holidays.has(day));
  const needed = working.filter((day) => !off.includes(day)).length;
  return needed === 0 ? null : `Christmas (${spanText(from, end)}) would take ${needed}${needed < working.length ? ' more' : ''}.`;
}

// ---- the calendar ----

/** Monday is 0. */
export const weekdayOf = (day: string): number => daysBetween(mondayOf(day), day);
const isWeekend = (day: string): boolean => weekdayOf(day) > 4;

export const daysOfMonth = (year: number, month: number): string[] => {
  const first = `${year}-${String(month + 1).padStart(2, '0')}-01`;
  return Array.from({ length: new Date(Date.UTC(year, month + 1, 0)).getUTCDate() }, (_, i) => addDays(first, i));
};

/** A day of a trip. `number` is null on a day it could be moved to. */
export type TripDay = { trip: YearTrip; number: number | null };
/** What the days belong to: to the first trip when two share one, and to other dates only where nothing is. */
export function tripDays(trips: YearTrip[], today: string): Map<string, TripDay> {
  const days = new Map<string, TripDay>();
  const put = (trip: YearTrip, from: string, to: string, isItself: boolean) => {
    for (let day = from, number = 1; day <= to; day = addDays(day, 1), number++) if (!days.has(day)) days.set(day, { trip, number: isItself ? number : null });
  };
  for (const trip of trips) put(trip, trip.from, trip.to, true);
  for (const trip of trips) for (const { from, to } of otherDatesOf(trip, today)) put(trip, from, to, false);
  return days;
}

/** How a day looks in the calendar: the names of its styles. */
export function marksOf(day: string, days: Map<string, TripDay>, holidays: Set<string>, today: string): string[] {
  const [weekday, on] = [weekdayOf(day), days.get(day)];
  const isSame = (other: string) => days.get(other)?.trip === on?.trip && (days.get(other)?.number === null) === (on?.number === null);
  const isTaken = (other: string) => days.get(other) !== undefined && days.get(other)?.number !== null;
  const saturday = addDays(day, 5 - weekday);
  const has = (numbers: number[] | undefined) => on !== undefined && on.number !== null && numbers?.includes(on.number) === true;
  const marks: [string, boolean][] = [
    ['weekend', weekday > 4],
    ['free', weekday > 4 && day >= today && !isTaken(saturday) && !isTaken(addDays(saturday, 1))],
    ['holiday', holidays.has(day)],
    ['past', day < today],
    ['now', day === today],
    ['on', on !== undefined],
    ['first', on !== undefined && (weekday === 0 || dateOf(day) === 1 || !isSame(addDays(day, -1)))],
    ['last', on !== undefined && (weekday === 6 || dateOf(addDays(day, 1)) === 1 || !isSame(addDays(day, 1)))],
    ['perhaps', on !== undefined && (on.number === null || on.trip.plan?.areDatesSettled === false)],
    ['off', has(on?.trip.plan?.daysOff)],
    ['work', has(on?.trip.plan?.workDays)],
  ];
  return marks.filter(([, is]) => is).map(([name]) => name);
}

// ---- what is to be done ----

export type Task = { trip: YearTrip; todo: PlanTodo };
export const taskKey = ({ trip, todo }: Task): string => `${trip.id} ${todo.id}`;
/** What is to be done for the trips that are not over, the first one due first; what was `ticked` a moment ago stays in its place. */
export const tasksOf = (trips: YearTrip[], today: string, ticked: ReadonlySet<string> = new Set()): Task[] =>
  trips
    .filter((trip) => !isOver(trip, today))
    .flatMap((trip) => (trip.plan?.todos ?? []).map((todo) => ({ trip, todo })))
    .filter((task) => !task.todo.isDone || ticked.has(taskKey(task)))
    .sort((a, b) => (a.todo.due ?? '9').localeCompare(b.todo.due ?? '9'));
/** Null for something that can be done whenever. */
export const dueText = ({ due, dueText: said }: PlanTodo): string | null => said ?? (due === null ? null : dayText(due));

/** The trips that need days off and are not over: all of them are one thing to ask for. */
export const asksOf = (trips: YearTrip[], today: string): YearTrip[] => trips.filter((trip) => !isOver(trip, today) && daysOffOf(trip).length > 0);
/** `25 days`, or `7 of 25 approved` once some are. */
export function askedText(asks: YearTrip[]): string {
  const sum = (those: YearTrip[]) => those.reduce((all, trip) => all + daysOffOf(trip).length, 0);
  const approved = sum(asks.filter((trip) => trip.plan?.areDaysOffApproved));
  return approved === 0 ? counted(sum(asks), 'day', 'days') : `${approved} of ${sum(asks)} approved`;
}

// ---- changes ----

/** The year with something else in the plan of one of its trips. */
export const withHead = (year: TripYear, tripId: string, change: (head: TripPlanHead) => Partial<TripPlanHead>): TripYear => ({
  ...year,
  trips: year.trips.map((trip) => (trip.id === tripId && trip.plan !== null ? { ...trip, plan: { ...trip.plan, ...change(trip.plan) } } : trip)),
});
export const withTick = (year: TripYear, { trip, todo }: Task, isDone: boolean): TripYear =>
  withHead(year, trip.id, ({ todos }) => ({ todos: todos.map((one) => (one.id === todo.id ? { ...one, isDone } : one)) }));

// ---- the small drawing of a way ----

/** The ways of the days in a box, and the gaps between them, such as a train: paths of an SVG. Null when there is no line yet. */
export function drawingOf(outline: string[], width: number, height: number): { way: string; gaps: string } | null {
  const lines = outline.map(decoded).filter((line) => line.length > 1);
  if (lines.length === 0) return null;
  const all = lines.flat();
  const latitudes = all.map(([, latitude]) => latitude);
  // a degree to the east is shorter than one to the north
  const narrow = Math.cos((((Math.min(...latitudes) + Math.max(...latitudes)) / 2) * Math.PI) / 180);
  const flat = ([longitude, latitude]: Coordinate): [number, number] => [longitude * narrow, -latitude];
  const [xs, ys] = [all.map((place) => flat(place)[0]), all.map((place) => flat(place)[1])];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [wide, high] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const edge = 3;
  const scale = Math.min((width - 2 * edge) / (wide || 1e-9), (height - 2 * edge) / (high || 1e-9));
  const at = (place: Coordinate): string => {
    const [x, y] = flat(place);
    return `${((width - wide * scale) / 2 + (x - left) * scale).toFixed(1)} ${((height - high * scale) / 2 + (y - top) * scale).toFixed(1)}`;
  };
  const gaps = lines.slice(1).flatMap((line, i) => {
    const [from, to] = [at(lines[i].at(-1)!), at(line[0])];
    return from === to ? [] : [`M${from}L${to}`];
  });
  return { way: lines.map((line) => `M${line.map(at).join('L')}`).join(''), gaps: gaps.join('') };
}
