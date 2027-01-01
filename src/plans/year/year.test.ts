import { encoded } from '@tkotosz/adventure-kit/map';
import { describe, expect, it } from 'vitest';
import type { PlanTodo, TripPlanHead, YearTrip } from '../api.ts';
import { holidaysOf } from './holidays.ts';
import { askedText, asksOf, christmasText, tripColor, datesText, daysOffIn, daysOfMonth, drawingOf, dueText, leftText, marksOf, nextOf, otherDatesOf, roughKilometers, spanText, tasksOf, tripDays, weekdayOf, whenOf, withTick } from './year.ts';

const todo = (id: string, due: string | null, more: Partial<PlanTodo> = {}): PlanTodo => ({ id, what: id, note: null, due, dueText: null, isHard: false, phone: null, isDone: false, ...more });
const head = (more: Partial<TripPlanHead> = {}): TripPlanHead => ({
  summary: null, color: null, sleep: null, people: null, areDatesSettled: true, otherDates: [], daysOff: [], areDaysOffApproved: false, daysOffNote: null, workDays: [], todos: [], open: [], tickets: [], pack: [],
  weather: [], log: [], ideas: [], trail: null, stages: [], leftBehind: [], files: [], isOnSite: false, ...more,
});
const trip = (id: string, from: string, to: string, plan: Partial<TripPlanHead> | null = {}, more: Partial<YearTrip> = {}): YearTrip => ({
  id, name: id, from, to, state: 'PLANNED', plan: plan && head(plan), rideDayCount: 0, distanceMeters: 0, climbMeters: 0, outline: [], ...more,
});
const MILL = trip('mill', '2027-05-04', '2027-05-09', { daysOff: [1, 2, 3, 4], areDaysOffApproved: true, todos: [todo('ferry', '2027-05-05'), todo('stove', null), todo('tent', '2027-02-09', { isDone: true })] });
const FOG = trip('fog', '2027-12-29', '2028-01-02', { daysOff: [1, 2, 3, 5, 9], workDays: [4], todos: [todo('boots', '2027-04-30')] });
const TODAY = '2027-05-06';

describe('dates', () => {
  it('are said as short as they can be', () => {
    expect([spanText('2027-06-10', '2027-06-20'), spanText('2027-04-30', '2027-05-03'), spanText('2027-05-03', '2027-05-03')]).toEqual(['10 to 20 June', '30 April to 3 May', '3 May']);
    expect(datesText(['2027-06-11', '2027-06-14', '2027-06-15', '2027-06-16'])).toBe('11 and 14 to 16 June');
    expect(datesText(['2027-05-14', '2027-05-15', '2027-07-09'])).toBe('14 and 15 May, 9 July');
    expect(datesText(['2027-07-31', '2027-08-01', '2027-08-02', '2027-08-09'])).toBe('31 July to 2 and 9 August');
  });
  it('stand beside a trip, with a perhaps when they are not settled', () => {
    expect(whenOf(MILL)).toEqual({ large: '4 – 9', small: 'May' });
    expect(whenOf(FOG)).toEqual({ large: '29 Dec', small: 'to 2 Jan' });
    expect(whenOf(trip('a', '2027-05-04', '2027-05-04', { areDatesSettled: false }))).toEqual({ large: '4', small: 'May, perhaps' });
  });
});

describe('the sum', () => {
  it('counts the days off of its own year, and none a trip has lost', () => {
    expect(daysOffIn({ year: 2027, daysOffAllowance: null, trips: [MILL, FOG, trip('bare', '2027-06-01', '2027-06-02', null)] })).toEqual(['2027-05-04', '2027-05-05', '2027-05-06', '2027-05-07', '2027-12-29', '2027-12-30', '2027-12-31']);
    expect(daysOffIn({ year: 2028, daysOffAllowance: null, trips: [FOG] })).toEqual(['2028-01-02']);
  });
  it('rounds the kilometers as one says them', () => {
    const far = (meters: number) => roughKilometers([trip('a', TODAY, TODAY, null, { distanceMeters: meters })]);
    expect([far(214_000), far(3_941_000), far(0)]).toEqual(['210 km', '3 900 km', null]);
  });
  it('says what is left of the days off', () => {
    expect([leftText(26, 25), leftText(26, 26), leftText(26, 29)]).toEqual(['1 day left for the rest of the year.', 'No day left for the rest of the year.', 'That is 3 days more than you have.']);
  });
  it('says what Christmas would take', () => {
    expect(christmasText(2027, [])).toBe('Christmas (20 to 31 December) would take 9.');
    expect(christmasText(2027, daysOffIn({ year: 2027, daysOffAllowance: null, trips: [FOG] }))).toBe('Christmas (20 to 31 December) would take 6 more.');
    expect(christmasText(2028, []), 'Christmas Eve is a Sunday').toBe('Christmas (24 to 31 December) would take 3.');
    expect(christmasText(2028, ['2028-12-27', '2028-12-28', '2028-12-29'])).toBeNull();
  });
});

describe('the next trip', () => {
  it('is the one that is on, or the first to come', () => {
    expect(nextOf([MILL, FOG], TODAY)).toMatchObject({ trip: { id: 'mill' }, words: 'Under way, day 3 of 6', isOn: true });
    expect(nextOf([MILL, FOG], '2027-05-10')).toMatchObject({ trip: { id: 'fog' }, words: 'Next, in 33 weeks', isOn: false });
    expect(nextOf([MILL, FOG], '2027-12-28')?.words).toBe('Next, tomorrow');
    expect(nextOf([MILL], '2027-05-10')).toBeNull();
  });
  it('has the color of its plan, else always the same one', () => {
    expect(tripColor({ id: 'a', plan: head({ color: '#123456' }) })).toBe('#123456');
    expect(tripColor({ id: 'mill', plan: null })).toBe(tripColor(MILL));
  });
});

describe('the calendar', () => {
  const marks = (day: string, trips = [MILL, FOG], today = TODAY) => marksOf(day, tripDays(trips, today), holidaysOf(Number(day.slice(0, 4))), today);
  it('begins on Monday and has every day', () => {
    expect([weekdayOf('2027-05-03'), weekdayOf('2027-05-09'), daysOfMonth(2028, 1).length, daysOfMonth(2027, 11).at(-1)]).toEqual([0, 6, 29, '2027-12-31']);
  });
  it('marks the days of a trip, those off and those of work', () => {
    expect(marks('2027-05-04')).toEqual(['past', 'on', 'first', 'off']);
    expect(marks('2027-05-06')).toEqual(['now', 'on', 'off']);
    expect(marks('2027-05-09')).toEqual(['weekend', 'on', 'last']);
    expect(marks('2027-12-31'), 'the month ends').toEqual(['on', 'last', 'off']);
    expect(marks('2028-01-01')).toEqual(['weekend', 'holiday', 'on', 'first', 'work']);
  });
  it('marks a weekend as free only when both of its days are, and none that is over', () => {
    expect(marks('2027-05-15')).toEqual(['weekend', 'free']);
    expect(marks('2027-05-16')).toEqual(['weekend', 'free']);
    expect(marks('2027-05-01')).toEqual(['weekend', 'holiday', 'past']);
    expect(marks('2027-05-16', [trip('a', '2027-05-15', '2027-05-15')])).toEqual(['weekend']);
  });
  it('shows dates that are not settled, and other ones, as perhaps', () => {
    const loose = trip('loose', '2027-10-08', '2027-10-09', { areDatesSettled: false, daysOff: [1], otherDates: [{ from: '2027-10-10', to: '2027-10-11', note: null }, { from: '2027-12-30', to: '2027-12-30', note: null }] });
    expect(marks('2027-10-08', [loose])).toEqual(['on', 'first', 'perhaps', 'off']);
    expect(marks('2027-10-09', [loose])).toEqual(['weekend', 'on', 'last', 'perhaps']);
    expect(marks('2027-10-11', [loose])).toEqual(['on', 'first', 'last', 'perhaps']);
    expect(tripDays([loose, FOG], TODAY).get('2027-12-30'), 'a trip goes before a possibility').toMatchObject({ trip: { id: 'fog' }, number: 2 });
  });
  it('shows other dates only of a trip that is to come, and none that have begun', () => {
    const past = { from: '2027-10-08', to: '2027-10-11', note: null };
    const next = { from: '2027-10-30', to: '2027-10-31', note: null };
    const hills = trip('hills', '2027-10-16', '2027-10-17', { otherDates: [past, next] });
    expect([otherDatesOf(hills, '2027-10-08'), otherDatesOf(hills, '2027-10-09'), otherDatesOf(hills, '2027-10-16')]).toEqual([[past, next], [next], []]);
    expect(otherDatesOf(trip('bare', '2027-10-16', '2027-10-17', null), TODAY)).toEqual([]);
    expect(marks('2027-10-30', [hills], '2027-10-13')).toEqual(['weekend', 'free', 'on', 'first', 'perhaps']);
    expect(marks('2027-10-30', [hills], '2027-10-18'), 'the trip is over').toEqual(['weekend', 'free']);
  });
});

describe('what is to be done', () => {
  const keys = (today: string, ticked: string[] = []) => tasksOf([MILL, FOG], today, new Set(ticked)).map((task) => task.todo.id);
  it('comes by date, without what is done and the trips that are over', () => {
    expect(keys(TODAY)).toEqual(['boots', 'ferry', 'stove']);
    expect(keys(TODAY, ['mill tent'])).toEqual(['tent', 'boots', 'ferry', 'stove']);
    expect(keys('2027-06-01')).toEqual(['boots']);
  });
  it('says when it is due', () => {
    expect([dueText(todo('a', '2027-01-15')), dueText(todo('a', '2027-01-15', { dueText: 'January' })), dueText(todo('a', null))]).toEqual(['15 January', 'January', null]);
  });
  it('is ticked in the year', () => {
    const [task] = tasksOf([MILL], TODAY);
    const year = withTick({ year: 2027, daysOffAllowance: 25, trips: [MILL, FOG] }, task, true);
    expect(tasksOf(year.trips, TODAY).map((t) => t.todo.id)).toEqual(['boots', 'stove']);
  });
  it('has the days off of all trips as one', () => {
    expect(asksOf([MILL, FOG, trip('b', '2027-06-01', '2027-06-02')], TODAY).map((t) => t.id)).toEqual(['mill', 'fog']);
    expect(askedText([MILL, FOG])).toBe('4 of 8 approved');
    expect(askedText([FOG])).toBe('4 days');
  });
});

describe('the drawing of a way', () => {
  it('fits the box, with the gaps between the days', () => {
    const drawing = drawingOf([encoded([[6, 45], [6, 46]]), encoded([[6, 46], [6, 46.5]]), encoded([[6, 47], [6, 47.5]])], 72, 44);
    expect(drawing).toEqual({ way: 'M36.0 41.0L36.0 25.8M36.0 25.8L36.0 18.2M36.0 10.6L36.0 3.0', gaps: 'M36.0 18.2L36.0 10.6' });
  });
  it('is none without a line', () => {
    expect(drawingOf([], 72, 44)).toBeNull();
    expect(drawingOf([encoded([[6, 45]])], 72, 44)).toBeNull();
  });
});
