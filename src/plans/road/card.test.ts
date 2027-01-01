import { describe, expect, it } from 'vitest';
import type { PlanDay, PlanTime } from '../api.ts';
import { cardOf } from './card.ts';
import { roadDays, type DayChoice } from './choices.ts';
import { at, day, route, time, version, withTimes } from './made.ts';
import { moved, positionOf } from './times.ts';

/** The card and the times of a day at a minute. */
function road(planned: PlanDay, minute: number, choice: DayChoice = {}, tomorrow?: PlanDay) {
  const [today] = roadDays([planned], { [planned.day]: choice });
  const position = positionOf(today, choice, minute);
  const state = moved(today, choice, minute, position);
  const card = cardOf({ day: today, tomorrow: tomorrow && roadDays([tomorrow], {})[0], minute, choice, position, moved: state, sunset: at(21) });
  return { card, state, position, buttons: card.actions.map((action) => (action.kind === 'call' ? `Call${action.isMain === true ? '!' : ''}` : action.label)), times: state.times.map((one) => one.at) };
}
const planned = (times: PlanTime[], more: Partial<PlanDay> = {}) => day(1, { versions: [version('The plan', times)], ...more });

const boat = (more: Partial<PlanTime> = {}) => time(at(9), 'Boat', { kind: 'FIXED', beThereBy: at(8, 50), wayMinutes: 25, leaveFrom: 0, arrivesAt: at(9, 30), phone: '+33 1 99 00 11 22', ifMissed: 'The bridge is an hour away.', ...more });
const MORNING = [time(at(8), 'Leave'), boat(), time(at(10), 'Mill')];

describe('a boat that does not wait', () => {
  it('says when to leave, and when at the latest: there by 8:50, 25 minutes of way', () => {
    const { card, buttons } = road(planned(MORNING), at(7, 40));
    expect(card).toMatchObject({ label: 'Next fixed time', big: '9:00', what: 'Boat', isBad: false, lines: ['Leave by **8:00**, at the latest 8:25. In 20 minutes.', '25 min on the way, be there by 8:50.'] });
    expect(buttons).toEqual(['Call']);
  });
  it('once it is time to have left, it asks only after the latest time', () => {
    expect(road(planned(MORNING), at(8, 20)).card.lines).toEqual(['Be there by **8:50**, in 30 minutes.', 'Not left yet? 8:25 is the latest.']);
    expect(road(planned(MORNING), at(8, 25)).card.lines[1]).toBe('Not left yet? 8:25 is the latest.');
    const asked = road(planned(MORNING), at(8, 26));
    expect([asked.card.lines, asked.buttons, asked.card.isBad]).toEqual([['The latest time to leave was **8:25**. Are you on the way?'], ['Yes, on the way', 'No, still here', 'Call'], false]);
    expect(asked.card.actions[1]).toEqual({ kind: 'late', minutes: 26, label: 'No, still here' });
    expect(road(planned(MORNING), at(8, 26), { onTheWay: 'Boat' }).card.lines).toEqual(['Be there by **8:50**, in 24 minutes.']);
  });
  it('takes up a delay as long as one still makes it, and the day goes on in time', () => {
    const late = road(planned(MORNING), at(7, 40), { late: 25, lateAt: at(7, 40) });
    expect([late.card.lines[0], late.times, late.state.lost]).toEqual(['Leave by **8:25**, not later. In 45 minutes.', [at(8, 25), at(9), at(10)], null]);
  });
  it('is missed a minute later, and everything after it with it', () => {
    const late = road(planned(MORNING), at(7, 40), { late: 26, lateAt: at(7, 40) });
    expect(late.card).toMatchObject({ label: 'Too late for this one', big: '9:00', isBad: true, lines: ['If you leave at 8:26: 8:25 is the latest, to be there by 8:50.', 'The bridge is an hour away.'] });
    expect(late.buttons).toEqual(['Call', 'We made it']);
    expect(late.state.times.map((one) => one.isLost)).toEqual([false, true, true]);
    expect(road(planned(MORNING), at(8, 30), { late: 30, lateAt: at(8, 30) }).card.lines[0]).toBe('You had to leave by 8:25, to be there by 8:50.');
  });
  it('after it left one is aboard, then comes the next', () => {
    expect(road(planned(MORNING), at(9)).card.big).toBe('9:00');
    // what comes after it counts more than being aboard
    expect(road(planned(MORNING), at(9, 1)).card).toMatchObject({ label: 'Next', big: '10:00', lines: ['In 59 minutes.'] });
    expect(road(planned(MORNING.slice(0, 2)), at(9, 10)).card).toMatchObject({ label: 'On the way', big: '9:30', lines: ['Arrives in 20 minutes.'] });
    const night = [time(at(20), 'Leave'), boat({ at: at(22), beThereBy: at(21, 50), arrivesAt: 1440 + at(9), what: 'Night train, arrives 9:00' })];
    expect(road(planned(night), at(23)).card).toMatchObject({ big: '9:00', what: 'Night train', lines: ['Arrives tomorrow.'] });
  });
  it('a delay told after it left moves only what is to come', () => {
    const late = road(planned(MORNING), at(9, 50), { late: 30, lateAt: at(9, 50) });
    expect([late.times, late.state.lost, late.state.times[0].isPast]).toEqual([[at(8), at(9), at(10, 30)], null, true]);
  });
  it('without a known way it claims nothing and asks', () => {
    const late = road(planned([time(at(8), 'Leave'), boat({ wayMinutes: null, leaveFrom: null })]), at(8), { late: 15, lateAt: at(8) });
    expect([late.card.isBad, late.card.lines[1]]).toEqual([false, '15 minutes late: can you still be there? If not: The bridge is an hour away.']);
    expect(road(planned([boat({ wayMinutes: 25, leaveFrom: null })]), at(8), { late: 15, lateAt: at(8) }).card.lines[1]).toMatch(/^15 minutes late/);
  });
  it('a change of trains is ready when the first one arrives', () => {
    const late = road(planned([boat({ leaveFrom: null, readyAt: at(8, 44), wayMinutes: 5 })]), at(8), { late: 2, lateAt: at(8) });
    expect([late.state.lost?.what, late.card.lines[0]]).toEqual(['Boat', 'If you leave at 8:46: 8:45 is the latest, to be there by 8:50.']);
  });
  it('a second one takes the delay that is left, which is none', () => {
    const two = [...MORNING, time(at(11), 'Leave the mill'), boat({ at: at(12), what: 'Ferry', beThereBy: at(11, 50), leaveFrom: 3, wayMinutes: 45 })];
    expect(road(planned(two), at(7, 40), { late: 20, lateAt: at(7, 40) }).state.times.map((one) => [one.at, one.isLost])).toEqual([[at(8, 20), false], [at(9), false], [at(10), false], [at(11), false], [at(12), false]]);
  });
});

describe('another one later that day', () => {
  const later = (more: Partial<PlanTime>) => planned(MORNING, { versions: [version('Early', MORNING), version('Late', [time(at(11), 'Leave'), boat({ at: at(12), beThereBy: at(11, 50), ...more })])], backup: { title: 'Around', text: null, steps: [], legs: [], note: null, tooLate: null } });
  const late = { late: 60, lateAt: at(7, 40) };
  it('is offered', () => {
    const { card, buttons } = road(later({}), at(7, 40), late);
    expect([card.lines[1], buttons]).toEqual(['The next one is at **12:00**.', ['Take the 12:00', 'The way around', 'Call', 'We made it']]);
    expect(card.actions[0]).toMatchObject({ kind: 'take', version: 1 });
  });
  it('with a doubt the call comes first', () => {
    const { card, buttons } = road(later({ source: 'an old timetable', doubt: 'Another page has one a day.' }), at(7, 40), late);
    expect([card.lines[1], buttons]).toEqual(['Perhaps at **12:00** (an old timetable): call first. Another page has one a day.', ['Call!', 'Plan with the 12:00', 'The way around', 'We made it']]);
  });
  it('but not when one is too late for that one as well', () => expect(road(later({}), at(11, 30), { late: 300, lateAt: at(8) }).buttons).toEqual(['The way around', 'Call', 'We made it']));
});

describe('a road that closes', () => {
  const tide = time(at(9, 10), 'The tide', { kind: 'CLOSES', alongMeters: 11_000, beThereBy: at(8, 50), wayMinutes: 45, leaveFrom: 0, ifMissed: 'Coffee until 12:05.' });
  const opens = time(at(12, 5), 'The road opens', { kind: 'OPENS', opensAt: at(12, 5), alongMeters: 11_000 });
  const early = [time(at(7, 45), 'Leave', { alongMeters: 0 }), tide, time(at(10), 'Mill', { alongMeters: 20_000 })];
  const island = planned(early, { route: route(40), versions: [version('Before the tide', early), version('A slow morning', [opens, time(at(13), 'Mill')])] });

  it('has a time to leave for it, too', () => expect(road(island, at(7, 30)).card).toMatchObject({ label: 'This road closes', big: '9:10', lines: ['Leave by **7:45**, at the latest 8:05. In 15 minutes.', '45 min on the way, be there by 8:50.'] }));
  it('too late for it is not a missed ride: no red, and the other way the day can go', () => {
    const { card, buttons, state } = road(island, at(7, 40), { late: 30, lateAt: at(7, 40) });
    expect([card.isBad, state.lost, card.lines]).toEqual([false, null, ['If you leave at 8:15 it is closed when you get there: 8:05 is the latest.', 'Coffee until 12:05.']]);
    expect(buttons).toEqual(['A slow morning']);
  });
  it('is behind one who is past its kilometer', () => expect(road(island, at(9), { km: 14, kmAt: at(8, 55) }).card).toMatchObject({ label: 'Next', what: 'Mill' }));
  it('without a known way it only says when', () => expect(road(planned([time(at(8, 45), 'The road closes', { kind: 'CLOSES', note: 'Off before it.' })]), at(8)).card).toMatchObject({ label: 'This road closes', lines: ['Off before it.', 'In 45 minutes.'] }));
  it('waiting for it to open takes up the delay', () => {
    const waiting = planned([time(at(8, 45), 'The road closes', { kind: 'CLOSES' }), opens, time(at(13), 'Mill')]);
    expect(road(waiting, at(8), { late: 60, lateAt: at(8) }).times).toEqual([at(8, 45), at(12, 5), at(13)]);
    expect(road(waiting, at(12, 30), { late: 60, lateAt: at(8) }).times).toEqual([at(8, 45), at(12, 5), at(13)]);
    expect(road(waiting, at(10)).card).toMatchObject({ label: 'This road is closed until', big: '12:05', lines: ['Nothing to hurry for: it opens in 2 h 5.'] });
  });
});

describe('a train at the end of the ride', () => {
  const train = time(at(18), 'Train home', { kind: 'FIXED', beThereBy: at(17, 45), isRestOfRide: true, ifMissed: 'One more at 20:00.' });
  const ride = planned([time(at(8), 'Leave'), train], { route: route(80) });
  it('the way there is worked out from the kilometer', () => {
    expect(road(ride, at(15), { km: 40, kmAt: at(15) }).card.lines).toEqual(['Be there by **17:45**.', '40 km to go, about 1 h 55: leave here by **15:50** at the latest.']);
    expect(road(ride, at(15)).card.lines[1]).toMatch(/if you are at the kilometer below\.$/);
  });
  it('is missed when one is too far from it', () => {
    const late = road(ride, at(15, 51), { km: 40, kmAt: at(15, 51) });
    expect([late.card.isBad, late.card.lines, late.buttons]).toEqual([true, ['40 km to go, about 1 h 55: you had to leave here by 15:50, to be there by 17:45.', 'One more at 20:00.'], []]);
  });
  it('but a kilometer set long ago says nothing of that: it asks where one is', () => {
    const { card } = road(ride, at(16, 30), { km: 30, kmAt: at(15, 55) });
    expect([card.isBad, card.lines[1]]).toEqual([false, '34 km to go, about 1 h 40 from the kilometer below, and the latest time to leave there was **16:05**. Slide to where you are.']);
  });
});

describe('something to aim for', () => {
  const top = time(at(12), 'Over the top', { kind: 'AIM', note: 'No shade', alongMeters: 20_000 });
  it('moves with the delay, and says by how much', () => {
    expect(road(planned([top]), at(11, 20)).card).toMatchObject({ label: 'You aim for', big: '12:00', lines: ['No shade. In 40 minutes.'] });
    expect(road(planned([top]), at(11, 20), { late: 30, lateAt: at(11, 20) }).card).toMatchObject({ big: '12:00', lines: ['**At 12:30 by now, 30 minutes later.** No shade.'] });
  });
  it('on the way to a boat the boat counts more', () => expect(road(planned([time(at(7), 'Leave'), { ...top, at: at(8) }, boat()]), at(7, 30)).card.what).toBe('Boat'));
});

describe('a day without fixed times', () => {
  const night = { name: 'Camping at the Lock', text: null, url: null, phone: '+33 1 99 00 22 33', season: null, isBooked: false };
  it('says how far it still is, and how long', () => {
    expect(road(day(1, { route: route(80), night }), at(8, 30)).card).toMatchObject({ label: 'By the plan', big: '80 km', what: 'Tonight: Camping at the Lock', lines: ['About 3 h 50 of riding left, without long stops: there at 12:20 at the earliest. Sunset 21:00.'] });
    expect(road(day(1, { route: route(80), night }), at(11), { km: 60, kmAt: at(11) }).card).toMatchObject({ label: 'To go', big: '20 km' });
    expect(road(day(1, { kind: 'HIKE', route: route(10) }), at(8)).card).toMatchObject({ big: '10 km', what: 'No fixed time today', lines: [expect.stringContaining('of walking left')] });
  });
  it('and when one is there', () => {
    expect(road(day(1, { route: route(80) }), at(19), { km: 80, kmAt: at(19) }, day(2, { brief: 'The early boat' })).card).toMatchObject({ big: null, what: 'You are there. Nothing else today.', lines: ['Tomorrow: The early boat'] });
    expect(road(planned([time(at(8), 'Leave'), time(at(12), 'At the campsite')], { route: route(40) }), at(13)).card.what).toBe('You are there. Nothing else today.');
    // the kilometer that was set counts more than the clock
    expect(road(planned([time(at(8), 'Leave'), time(at(12), 'At the campsite')], { route: route(40) }), at(13), { km: 15, kmAt: at(13) }).card).toMatchObject({ label: 'To go', big: '25 km' });
    expect([road(day(1, { kind: 'REST' }), at(9)).card.what, road(day(1), at(9)).card.what]).toEqual(['Nothing fixed today.', 'Nothing fixed today.']);
  });
  it('but never by a guess: then it asks where one is, and the whole way is ahead', () => {
    const { card, position } = road(day(1, { route: route(80), night }), at(14));
    expect([card.what, card.big, card.lines]).toEqual(['By now you could be there', null, ['Are you? Slide to where you are, below. The whole way is 80 km, about 3 h 50 of riding.', 'Tonight: Camping at the Lock']]);
    expect(position).toMatchObject({ km: 0, isUnknown: true });
    // a time to leave says nothing of when one arrives
    expect(road(planned([time(at(8), 'Leave')], { route: route(80) }), at(14)).card.what).toBe('By now you could be there');
    expect(road(planned([time(at(6), 'Train', { kind: 'FIXED', arrivesAt: at(11) })], { route: route(80) }), at(11, 10)).card.big).toBe('77 km');
  });
  it('a day of travel tells of its way while it is surely ahead', () => {
    const travel = planned([time(at(6), 'Train', { kind: 'FIXED', arrivesAt: at(11) })], { kind: 'TRAVEL', route: route(20) });
    expect([road(travel, at(11, 1)).card.big, road(travel, at(20)).card.what]).toEqual(['20 km', 'By now you could be there']);
  });
  it('a delay moves the start that is guessed', () => {
    const ride = day(1, { route: route(80) });
    expect([road(ride, at(10)).position.km, road(ride, at(10), { late: 60, lateAt: at(10) }).position.km]).toEqual([31, 10]);
  });
});

it('times after midnight go on counting', () => {
  const { card } = road(planned([time(at(24, 30), 'At the room')]), 1455);
  expect(card).toMatchObject({ label: 'Next', big: '0:30', lines: ['In 15 minutes.'] });
});

it('by the plan one is where the delay leaves one', () => {
  const ride = withTimes([time(at(8), 'Leave', { alongMeters: 0 }), time(at(12), 'At the campsite', { alongMeters: 40_000 })], { route: route(40) });
  expect([positionOf(ride, {}, at(10)).km, positionOf(ride, { late: 60, lateAt: at(7) }, at(10)).km, positionOf(ride, { km: 99, kmAt: at(9) }, at(10)).km]).toEqual([20, 10, 40]);
});
