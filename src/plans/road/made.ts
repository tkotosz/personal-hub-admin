import type { PlanDay, PlanRoute, PlanTime, PlanVersion, TripPlan, TripPlanHead } from '../api.ts';
import { roadDays, type DayChoices, type RoadDay } from './choices.ts';

/** Invented days for the tests: what is left out is null or empty. */
export const at = (hour: number, minute = 0) => hour * 60 + minute;

export const time = (when: number, what: string, more: Partial<PlanTime> = {}): PlanTime => ({
  at: when, kind: 'MOVING', what, note: null, stay: null, alongMeters: null, beThereBy: null, wayMinutes: null, leaveFrom: null, readyAt: null, isRestOfRide: false, arrivesAt: null, why: null, ifMissed: null,
  phone: null, source: null, doubt: null, opensAt: null, ...more,
});
export const version = (name: string, times: PlanTime[], more: Partial<PlanVersion> = {}): PlanVersion => ({ name, times, endsThere: true, title: null, timesNote: null, route: null, night: null, goesWith: [], ...more });
/** Flat, with a point each kilometer and no line. */
export const route = (km: number, more: Partial<PlanRoute> = {}): PlanRoute => ({
  distanceMeters: km * 1000, climbMeters: 0, line: '', alongMeters: Array.from({ length: km + 1 }, (_, i) => i * 1000), heights: Array.from({ length: km + 1 }, () => 100), unpaved: [], facts: [], towns: [], points: [], fileName: null, file: null, ...more,
});
export const day = (number: number, more: Partial<PlanDay> = {}): PlanDay => ({
  number, day: `2031-06-${String(number).padStart(2, '0')}`, version: 1, kind: 'RIDE', title: `Day ${number}`, brief: null, lead: null, label: null, timeZone: null, route: null, versions: [], chosen: 0, timesNote: null, night: null,
  notes: [], open: [], otherWays: [], backup: null, sights: [], ...more,
});
/** A day on the road with these times. */
export const withTimes = (times: PlanTime[], more: Partial<PlanDay> = {}, choices: DayChoices = {}): RoadDay => roadDays([day(1, { versions: [version('The plan', times)], ...more })], choices)[0];

const HEAD: TripPlanHead = {
  summary: null, color: null, sleep: null, people: null, areDatesSettled: true, otherDates: [], daysOff: [], areDaysOffApproved: false, daysOffNote: null, workDays: [], todos: [], open: [], tickets: [], pack: [], weather: [], log: [], ideas: [], trail: null, stages: [], leftBehind: [], files: [], isOnSite: false,
};
export const planOf = (name: string, days: PlanDay[]): TripPlan => ({
  trip: { id: 'made', name, from: days[0].day, to: days.at(-1)!.day, state: 'ONGOING', plan: HEAD, rideDayCount: 0, distanceMeters: 0, climbMeters: 0, outline: [] }, timeZone: 'Europe/Paris', head: HEAD, days,
});
