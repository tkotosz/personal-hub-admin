import { expect, test } from 'vitest';
import type { PlanDay, PlanNight, PlanTime, PlanVersion, TripPlanHead, YearTrip } from '../api.ts';
import { asChosen, changesToo, climbFacts, climbText, clock, datesText, doubtText, downText, isRoof, lasting, latestLeave, lighterOf, lengthText, neededText, nightText, routeText, sentence, whenText } from './words.ts';

const time = (more: Partial<PlanTime>) => ({ at: 690, beThereBy: null, wayMinutes: null, leaveFrom: null, source: null, doubt: null, ...more }) as PlanTime;
const night = (more: Partial<PlanNight>): PlanNight => ({ name: 'Camping in the Dunes', text: null, url: null, phone: null, season: null, isBooked: false, ...more });

test('a day is told as its chosen version says, and as the day itself where that says nothing', () => {
  const way = (more: Partial<PlanVersion>) => ({ title: null, route: null, night: null, timesNote: null, goesWith: [], ...more }) as PlanVersion;
  const day = { number: 2, title: 'To the mill', route: null, night: night({}), timesNote: 'With breaks.', chosen: 1, versions: [way({}), way({ title: 'Beyond the mill', goesWith: [{ day: 2, version: 1 }, { day: 3, version: 1 }] })] } as unknown as PlanDay;
  expect(asChosen(day)).toMatchObject({ title: 'Beyond the mill', night: { name: 'Camping in the Dunes' }, timesNote: 'With breaks.' });
  expect(asChosen({ ...day, chosen: 0 }).title).toBe('To the mill');
  expect(asChosen({ ...day, versions: [] }).way).toBeNull();
  expect(changesToo(day, { from: '2027-05-31', to: '2027-06-03' })).toBe('2 June');
  expect(changesToo(day, { from: '2027-05-31', to: '2027-06-01' }), 'the trip got shorter').toBeNull();
  expect(changesToo({ ...day, versions: [way({})] }, { from: '2027-05-31', to: '2027-06-03' })).toBeNull();
});

test('times and lengths', () => {
  expect([530, 600, 1470].map(clock)).toEqual(['8:50', '10:00', '0:30']);
  expect([0, 45, 120, 190].map(lasting)).toEqual(['0 min', '45 min', '2 h', '3 h 10 min']);
  const way = (distanceMeters: number, climbMeters: number, ...heights: number[]) => routeText({ distanceMeters, climbMeters, heights, alongMeters: heights.map((_, i) => i * 1000) });
  expect([climbText(1234), way(42_400, 561), way(42_400, 561, 300, 220), way(14_500, 0), way(14_500, 0, 300, 100), way(0, 0)]).toEqual(['1 230 m', '42 km and 560 m up', '42 km, 560 m up and 640 m down', '15 km', '15 km and 200 m down', '']);
  expect([downText(1234), downText(4), downText(null)]).toEqual(['1 230 m', null, null]);
});

test('the totals: up, and down below it; what there is none of is not said', () => {
  expect(climbFacts(1130, 250)).toEqual([{ number: '1 130 m', text: 'up and down', down: '250 m' }]);
  expect([climbFacts(1130, null), climbFacts(0, 250), climbFacts(0, 0)]).toEqual([[{ number: '1 130 m', text: 'climb' }], [{ number: '250 m', text: 'down' }], []]);
  expect(lengthText(44_000, 1390, 1300)).toBe('44 km, 1 390 m up and 1 300 m down');
});

test('when a trip is: in one month, over two, over two years, on one day, and only perhaps', () => {
  const when = (from: string, to: string, state: YearTrip['state'] = 'PLANNED', areDatesSettled = true) => whenText({ from, to, state, plan: { areDatesSettled } as TripPlanHead });
  expect(when('2031-02-06', '2031-02-07')).toBe('Planned: 2031 February 6–7');
  expect(when('2031-02-27', '2031-03-02')).toBe('Planned: 2031 February 27 – March 2');
  expect(when('2031-12-30', '2032-01-02')).toBe('Planned: 2031 December 30 – 2032 January 2');
  expect([when('2031-02-06', '2031-02-06'), when('2031-02-06', '2031-02-07', 'PLANNED', false)]).toEqual(['Planned: 2031 February 6', 'Perhaps: 2031 February 6–7']);
  expect([when('2031-02-06', '2031-02-07', 'ONGOING', false), when('2031-02-06', '2031-02-07', 'FINISHED')]).toEqual(['Under way: 2031 February 6–7', 'Finished: 2031 February 6–7']);
  expect(whenText({ from: '2031-02-06', to: '2031-02-07', state: 'PLANNED', plan: null })).toBe('Planned: 2031 February 6–7');
});

test('a text gets a full stop where it has no end of its own', () => {
  expect(['With Robin ', 'Who knows?', 'Done.'].map(sentence)).toEqual(['With Robin.', 'Who knows?', 'Done.']);
});

test('dates by their numbers: three in a row as a span, across months, in any order', () => {
  expect(datesText('2027-05-04', [1, 2, 3, 4])).toBe('4 to 7 May');
  expect(datesText('2027-05-04', [4, 1, 2])).toBe('4, 5 and 7 May');
  expect(datesText('2027-07-31', [1, 3, 4, 5])).toBe('31 July and 2 to 4 August');
  expect(datesText('2027-07-30', [1, 2, 3])).toBe('30 July to 1 August');
  expect(datesText('2027-12-31', [1, 2])).toBe('31 December and 1 January');
});

test('when to leave for what does not wait, and what is not sure about it', () => {
  expect([latestLeave(time({})), latestLeave(time({ beThereBy: 670, wayMinutes: 162 })), latestLeave(time({ beThereBy: 670, wayMinutes: 6 }))]).toEqual([null, 505, 664]);
  expect(neededText(time({ beThereBy: 670, wayMinutes: 160, leaveFrom: 0 }))).toBe('be there by 11:10, leave at 8:30 at the latest');
  // from a place that is not in the times, or ten minutes before
  expect([neededText(time({ beThereBy: 670, wayMinutes: 6 })), neededText(time({ beThereBy: 680 })), neededText(time({}))]).toEqual(['be there by 11:10', null, null]);
  expect(doubtText(time({ source: 'A poster' }), '2027')).toBe('For 2027 not confirmed: A poster');
  expect(doubtText(time({ source: 'A poster', doubt: 'It is old.' }), '2027')).toBe('Not confirmed: A poster. It is old.');
  expect([doubtText(time({ doubt: 'It is old.' }), '2027'), doubtText(time({}), '2027')]).toEqual(['Not sure: It is old.', null]);
});

test('a night, and the colors of a trip', () => {
  expect([nightText(night({})), nightText(night({ season: 'April to October' })), nightText(night({ season: 'all year', isBooked: true }))]).toEqual(['', 'Open April to October', 'Booked · open all year']);
  expect(['Camping in the Dunes', 'The Quince Hut', 'Room above the hall', 'Camping at the Bedrock'].map((name) => isRoof(night({ name })))).toEqual([false, true, true, false]);
  expect(lighterOf('#000080')).toBe('rgb(140, 140, 198)');
});
