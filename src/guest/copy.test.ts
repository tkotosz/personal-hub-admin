import { expect, test } from 'vitest';
import { planOf, type GuestTrip } from './copy.ts';

const day = (number: number, more: object = {}) => ({ number, day: `2031-06-0${number}`, isPlanned: false, route: null, versions: [], otherWays: [], drives: [], sights: [], backup: null, ...more });
const trip = (plan: object | null) => ({ name: 'To the mill', from: '2031-06-01', to: '2031-06-02', timeZone: 'Europe/London', days: [], plan }) as unknown as GuestTrip;
const plan = {
  state: 'PLANNED', distanceMeters: 21_000, climbMeters: 300, rideDayCount: 0, summary: 'Two days on foot', color: null, trail: 'The Lantern Way', stages: [4],
  todos: [{ what: 'Book the hut', isDone: false }, { what: 'Ask for the key', isDone: true }], files: [], tickets: [], weather: [],
  days: [day(1, { isPlanned: true, drives: [{ name: 'To the start', stops: [] }], route: { points: [{ alongMeters: 9 }, { alongMeters: 2 }] } }), day(2)],
};

test('the plan a guest gets is drawn as the owner’s, and what they are not told is empty', () => {
  const { trip: about, head, days } = planOf(trip(plan))!;
  expect([about.name, about.from, about.state, about.distanceMeters]).toEqual(['To the mill', '2031-06-01', 'PLANNED', 21_000]);
  expect([head.summary, head.trail?.name, head.daysOff, head.leftBehind, head.isOnSite]).toEqual(['Two days on foot', 'The Lantern Way', [], [], false]);
  expect(head.todos.map(({ id, what }) => [id, what])).toEqual([['0', 'Book the hut'], ['1', 'Ask for the key']]);
  // a day nothing was planned for is at version 0, as the owner's
  expect(days.map(({ version }) => version)).toEqual([1, 0]);
  expect(days[0].drives[0].line).toBe('');
  expect(days[0].route!.points.map(({ alongMeters }) => alongMeters)).toEqual([2, 9]);
});

test('without a plan there is none to draw', () => {
  expect(planOf(trip(null))).toBeNull();
});
