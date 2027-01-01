import { describe, expect, it } from 'vitest';
import type { PlanDay, PlanTime } from '../api.ts';
import { cardOf } from './card.ts';
import { roadDays, type DayChoice } from './choices.ts';
import { at, day, route, time, version } from './made.ts';
import { moved, positionOf } from './times.ts';

const fixed = (when: number, what: string, more: Partial<PlanTime> = {}) => time(when, what, { kind: 'FIXED', ...more });
const train = (when: number, arrivesAt: number, what = 'Train', more: Partial<PlanTime> = {}) => fixed(when, what, { arrivesAt, ...more });
const atKm = (when: number, km: number, what: string, more: Partial<PlanTime> = {}) => time(when, what, { alongMeters: km * 1000, ...more });
const towns = (...of: [km: number, name: string][]) => of.map(([km, name]) => ({ alongMeters: km * 1000, name }));
/** A ride of so many kilometers; nothing says that its last time is the arrival. */
const ride = (km: number, times: PlanTime[], more: Partial<PlanDay> = {}, endsThere = false) => day(1, { route: route(km), versions: times.length === 0 ? [] : [version('The plan', times, { endsThere })], ...more });

/** `km 12`, `there`, or `perhaps there, from km 12`: one could be at the end, and that is the last known kilometer. */
function where(planned: PlanDay, minute: number, choice: DayChoice = {}): string {
  const position = positionOf(roadDays([planned], {})[0], choice, minute);
  return position.isThere ? 'there' : position.isUnknown ? `perhaps there, from km ${position.km}` : `km ${position.km}`;
}
function card(planned: PlanDay, minute: number, choice: DayChoice = {}) {
  const [today] = roadDays([planned], {});
  const position = positionOf(today, choice, minute);
  return cardOf({ day: today, tomorrow: undefined, minute, choice, position, moved: moved(today, choice, minute, position), sunset: null });
}

type Case = [when: number, where: string, choice?: DayChoice];
const CASES: [name: string, day: PlanDay, cases: Case[]][] = [
  // when the way begins
  ['no times: at 8:30', ride(80, []), [[at(8), 'km 0'], [at(10), 'km 31'], [at(13), 'perhaps there, from km 0']]],
  ['a morning train: when it arrives', ride(50, [train(at(6), at(11, 20))]), [[at(10), 'km 0'], [at(11, 20), 'km 0'], [at(12, 30), 'km 24'], [at(14), 'perhaps there, from km 0']]],
  ['a long morning train and a short ride', ride(40, [time(at(5), 'Leave home'), train(at(7), at(11))]), [[at(6), 'km 0'], [at(9), 'km 0'], [at(11, 5), 'km 2']]],
  ['a train there is no time for the ride before', ride(40, [time(at(11, 30), 'Leave home'), train(at(12), at(17, 30))]), [[at(12), 'km 0'], [at(18, 30), 'km 21']]],
  ['two morning trains in a row', ride(20, [train(at(6), at(8)), train(at(9, 30), at(11))]), [[at(8, 30), 'km 0'], [at(11, 5), 'km 2']]],
  ['a train into the evening and a ride after it', ride(20, [train(at(6), at(19))]), [[at(12), 'km 0'], [at(19, 30), 'km 10']]],
  ['the place after the train', ride(40, [train(at(6), at(8)), time(at(10, 25), 'Umbrella Row')]), [[at(10), 'km 0'], [at(11, 25), 'km 21']]],
  ['leaving after the train, with coffee before it', ride(40, [train(at(6), at(8)), time(at(8, 30), 'Coffee'), time(at(9), 'Start at the station'), time(at(12), 'Lunch')]), [[at(9), 'km 0'], [at(10), 'km 21']]],
  ['the car before the walk', ride(40, [time(at(5), 'Leave home by car'), time(at(8), 'Lower Whistle, both cars'), atKm(at(9), 20, 'Mill')]), [[at(7), 'km 0'], [at(8, 30), 'km 10']]],
  ['a day by train, and the ride to the campsite in the evening', ride(25, [time(at(8), 'Leave home'), train(at(9, 40), at(17, 30)), time(at(19, 15), 'Reach the campsite')], {}, true), [[at(9), 'km 0'], [at(12), 'km 0'], [at(17, 30), 'km 0'], [at(18, 30), 'km 14'], [at(19, 15), 'there']]],
  ['with little time left after the train', ride(12, [time(at(8), 'Leave home'), train(at(10), at(20, 30)), time(at(21, 30), 'Reach the campsite')], {}, true), [[at(12), 'km 0'], [at(21), 'km 6']]],
  ['the way to the train is a short one', ride(15, [time(at(8), 'Leave the hotel'), train(at(9, 40), at(19, 10), 'Train', { wayMinutes: 20, leaveFrom: 0 }), time(at(20, 30), 'Campsite at the Lock')], { kind: 'TRAVEL' }, true), [[at(9), 'km 0'], [at(12), 'km 0'], [at(19, 50), 'km 8']]],
  ['nobody rides all of it after the boat', ride(40, [time(at(8), 'Leave'), train(at(12), at(13), 'Boat'), time(at(13, 30), 'At the campsite')], {}, true), [[at(9), 'km 7'], [at(12, 10), 'km 30'], [at(13, 30), 'there']]],
  ['a train after the last kilometer is not the end when the plan has an arrival', ride(60, [time(at(8), 'Leave the campsite'), atKm(at(10, 30), 25, 'Mill'), train(at(13), at(13, 40)), time(at(17), 'Reach the campsite')], {}, true), [[at(12), 'km 33'], [at(14), 'km 44'], [at(17), 'there']]],
  ['nor is a ferry', ride(60, [time(at(8), 'Leave the campsite'), atKm(at(10, 30), 25, 'Mill'), train(at(13), at(13, 40), 'Ferry'), time(at(17), 'At the Goose Inn')], {}, true), [[at(14), 'km 44'], [at(17), 'there']]],
  ['nor one in the middle of the day', ride(60, [time(at(8), 'Leave the campsite'), train(at(12), at(13)), time(at(16), 'Reach the campsite')], {}, true), [[at(10), 'km 15'], [at(14), 'km 45'], [at(16), 'there']]],
  ['one that goes from the last town is', ride(60, [time(at(8), 'Leave the campsite'), train(at(12), at(13), 'Train Copperton – Tin Bridge'), time(at(16), 'At the hotel')], { route: route(60, { towns: towns([0, 'Lower Whistle'], [60, 'Copperton']) }) }, true), [[at(10), 'km 30'], [at(12, 1), 'there']]],
  ['leaving hours before a midday train is the ride', ride(50, [time(at(8), 'Leave the campsite'), train(at(11), at(14))]), [[at(9), 'km 17'], [at(10, 30), 'km 42'], [at(14, 30), 'there']]],
  ['a shorter one, too', ride(30, [time(at(7, 30), 'Leave the campsite'), train(at(10, 15), at(13, 40))]), [[at(9), 'km 16'], [at(13, 50), 'there']]],
  ['but not when one leaves the station after it', ride(50, [time(at(8), 'Leave the hotel'), train(at(11), at(14)), time(at(14, 20), 'Leave the station')]), [[at(10), 'km 0'], [at(14, 20), 'km 0'], [at(16), 'km 34']]],
  ['nor when one leaves the station long after the ride', ride(50, [time(at(8), 'Leave the campsite'), train(at(17), at(18)), time(at(18, 10), 'Leave for the concert')]), [[at(12, 30), 'km 25'], [at(17, 1), 'there']]],
  ['a short way to an evening train is not the day', ride(40, [time(at(8), 'Leave the campsite'), train(at(17), at(18), 'Train', { wayMinutes: 20 })]), [[at(12, 30), 'km 20'], [at(17, 1), 'there']]],
  ['the towns say which way a train goes', ride(60, [time(at(8), 'Leave the campsite'), train(at(12), at(14), 'Train Copperton – Tin Bridge')], { route: route(60, { towns: towns([0, 'Lower Whistle'], [60, 'Copperton']) }) }), [[at(10), 'km 30'], [at(12, 1), 'there']]],
  ['or that it arrives at the start', ride(20, [time(at(8), 'Leave the hotel'), train(at(14), at(17), 'Train Tin Bridge – Lower Whistle')], { route: route(20, { towns: towns([0, 'Lower Whistle'], [20, 'Copperton']) }) }), [[at(13), 'km 0'], [at(17, 30), 'km 10']]],
  ['only an evening train: at 8:30, or when one leaves', ride(50, [train(at(17), at(20))]), [[at(8, 30), 'km 0'], [at(12, 45), 'km 25'], [at(17, 1), 'there']]],
  ['only an evening train one has to be at the end for', ride(60, [train(at(17), at(18, 30), 'Train', { isRestOfRide: true, beThereBy: at(16, 50) })]), [[at(8, 30), 'km 0'], [at(12, 40), 'km 30'], [at(16, 49), 'km 59'], [at(16, 50), 'there']]],
  ['home in two trains', ride(50, [time(at(8), 'Leave'), train(at(16), at(16, 30)), train(at(16, 40), at(17))]), [[at(12), 'km 25'], [at(16, 1), 'there']]],
  ['a train in the morning and a ferry in the evening', ride(24, [train(at(10, 20), at(11, 40)), time(at(13, 30), 'Leave for the port'), train(at(18), 1440 + at(8), 'Ferry', { beThereBy: at(17, 30) })], { kind: 'TRAVEL' }), [[at(13), 'km 0'], [at(15, 30), 'km 12'], [at(17, 30), 'there']]],
  ['a place, and the way to the port in the afternoon', ride(24, [time(at(10, 20), 'The old harbor'), time(at(14), 'Leave for the port'), train(at(18), 1440 + at(8), 'Ferry', { beThereBy: at(17), wayMinutes: 80, leaveFrom: 1 })], { kind: 'TRAVEL' }), [[at(14), 'km 0'], [at(17), 'there']]],
  ['the way of the day is the one to the train', ride(10, [time(at(9), 'Leave the campsite'), train(at(10, 10), at(14), 'Train', { wayMinutes: 40, beThereBy: at(10) })], { kind: 'TRAVEL' }), [[at(9, 30), 'km 5'], [at(10), 'there']]],
  ['no time to leave: back from the first kilometer', ride(40, [atKm(at(12), 20, 'Over the top', { kind: 'AIM' })]), [[at(11), 'km 0'], [at(12), 'km 20'], [at(12, 30), 'km 30'], [at(13), 'perhaps there, from km 20']]],
  ['or at 8:30 when that one is far', ride(80, [atKm(at(14), 44, 'Mill')]), [[at(8, 30), 'km 0'], [at(11, 15), 'km 22'], [at(14), 'km 44']]],
  ['or earlier, to be there in time', ride(40, [atKm(at(9), 20, 'Mill')]), [[at(8), 'km 0'], [at(8, 30), 'km 9'], [at(9), 'km 20']]],
  ['the ride does not begin when a road opens', ride(70, [time(at(11, 20), 'The road to the island opens'), atKm(at(17), 40, 'Leave the mill'), atKm(at(19), 68, 'Across')]), [[at(8, 30), 'km 0'], [at(12), 'km 16'], [at(17), 'km 40']]],

  // between two known places, and after the last one
  ['a stop on the way is not the start', ride(60, [time(at(8), 'Leave'), time(at(9, 30), 'Coffee'), atKm(at(11), 45, 'Mill')]), [[at(9, 30), 'km 23'], [at(11), 'km 45']]],
  ['after the last kilometer at the pace of the day, and back to that one when it is a guess', ride(130, [time(at(6), 'Leave'), atKm(at(12), 100, 'Owl Rock')]), [[at(9), 'km 50'], [at(13, 20), 'km 127'], [at(13, 30), 'perhaps there, from km 100'], [at(23), 'perhaps there, from km 100']]],
  ['a time of arrival', ride(50, [time(at(8), 'Leave'), atKm(at(10), 30, 'Mill'), time(at(12), 'Camping at the Lock'), time(at(20), 'Sunset')], {}, true), [[at(11), 'km 40'], [at(11, 59), 'km 49'], [at(12), 'there'], [at(23), 'there']]],
  ['the last time is the arrival, whatever it is called', ride(50, [time(at(8), 'Leave'), time(at(13), 'The Goose')], {}, true), [[at(10, 30), 'km 25'], [at(13), 'there']]],
  ['the night has the name of the place', ride(50, [time(at(8), 'Leave'), time(at(13), 'The Goose Inn'), time(at(15), 'Museum')], { night: { name: 'Goose Inn', text: null, url: null, phone: null, season: null, isBooked: false } }), [[at(13), 'there']]],
  ['a hotel on the way is no arrival when the plan does not say so', ride(50, [time(at(8), 'Leave'), time(at(11), 'Hotel Owl')]), [[at(12), 'perhaps there, from km 0']]],
  ['nor is lunch there', ride(50, [time(at(8), 'Leave'), time(at(10, 30), 'Lunch at the hut'), time(at(16), 'At the campsite')], {}, true), [[at(12), 'km 25'], [at(16), 'there']]],
  ['dinner at the place', ride(50, [time(at(9), 'Leave'), time(at(19), 'Dinner at the Goose')]), [[at(14), 'km 25'], [at(19), 'there']]],
  ['something fixed in the morning is not behind the way', ride(40, [time(at(8), 'Leave'), fixed(at(10), 'Tour of the tower')]), [[at(9), 'km 21'], [at(11), 'perhaps there, from km 0']]],
  ['from the last kilometer on, the last time of all is the arrival', ride(60, [atKm(at(16), 30, 'Leave the mill'), fixed(at(18), 'Across to the island', { alongMeters: 56_000 })], {}, true), [[at(18), 'km 56'], [at(18, 20), 'there']]],
  ['a boat on the way has the kilometer of its town', ride(50, [time(at(8), 'Leave'), fixed(at(9), 'Ferry Quince – Lower Whistle'), time(at(9, 20), 'Land'), atKm(at(11), 20, 'Mill'), time(at(13), 'Leave the mill'), fixed(at(15), 'Ferry to the island'), time(at(17), 'Reach the campsite')], { route: route(50, { towns: towns([0, 'Quince'], [10, 'Ferry'], [20, 'Mill'], [40, 'Ferry'], [50, 'The Dunes']) }) }, true), [[at(8, 30), 'km 5'], [at(9), 'km 10'], [at(15), 'km 40'], [at(16), 'km 45'], [at(17), 'there']]],
  ['a boat is not at the town it goes to', ride(50, [time(at(8), 'Leave the campsite'), fixed(at(10), 'Ferry to Copperton'), time(at(10, 30), 'Land on the island'), time(at(15), 'Reach the campsite')], { route: route(50, { towns: towns([0, 'Quince'], [20, 'Tin Bridge'], [50, 'Copperton']) }) }, true), [[at(9), 'km 7'], [at(10, 10), 'km 15'], [at(11), 'km 21'], [at(15), 'there']]],
  ['not when nothing else says where one is, either', ride(50, [time(at(8), 'Leave the campsite'), fixed(at(10), 'Ferry to Copperton')], { route: route(50, { towns: towns([0, 'Quince'], [50, 'Copperton']) }) }), [[at(10, 5), 'km 43'], [at(12), 'perhaps there, from km 0']]],
  ['landing at the last town is not the arrival when the plan has one', ride(50, [time(at(9), 'Leave'), fixed(at(15), 'Ferry', { alongMeters: 30_000 }), time(at(16, 30), 'Land on Owl Island'), time(at(17), 'Reach the campsite')], { route: route(50, { towns: towns([0, 'Quince'], [49, 'Owl Island']) }) }, true), [[at(16, 30), 'km 45'], [at(17), 'there']]],
  ['in the town one left for', ride(30, [time(at(10), 'Leave for Copperton'), time(at(12), 'Museums of Copperton'), train(at(20), 1440 + at(8), 'Night train')], { kind: 'TRAVEL' }), [[at(11), 'km 15'], [at(12), 'there']]],
  ['but not when the way goes on from it', ride(60, [time(at(8), 'Leave for Copperton'), time(at(11), 'Museum of Copperton')], { route: route(60, { towns: towns([0, 'Quince'], [25, 'Copperton'], [60, 'Owl Rock']) }) }), [[at(10), 'km 41'], [at(11, 10), 'perhaps there, from km 0']]],
  ['but not for a word that is no town', ride(30, [time(at(10), 'Leave for the port'), time(at(12), 'Past the mill'), train(at(20), 1440 + at(8), 'Night train')], { kind: 'TRAVEL' }), [[at(14), 'km 12']]],
  ['a boat of which only the time is known is not the end', ride(60, [time(at(8), 'Leave'), fixed(at(13), 'Ferry')]), [[at(13, 30), 'perhaps there, from km 0']]],
  ['one waits for a boat, and is on it until it arrives', ride(30, [train(at(6), at(9)), train(at(11), at(12), 'Boat', { alongMeters: 20_000 }), atKm(at(13), 30, 'At the campsite')]), [[at(8), 'km 0'], [at(11, 30), 'km 20'], [at(12, 30), 'km 25'], [at(13), 'there']]],
  ['nobody has to be at a road when it closes', ride(20, [time(at(8), 'Leave'), atKm(at(9), 15, 'The road closes', { kind: 'CLOSES' }), atKm(at(10), 20, 'Mill')]), [[at(9), 'km 10']]],
  ['on foot: the cars, the walk, and the car fetched after it', ride(20, [time(at(7), 'Tin Bridge, both cars'), time(at(7, 40), 'Copperton, leave the first car'), time(at(9), 'Quince'), atKm(at(11), 8, 'Chapel'), atKm(at(15), 20, 'Copperton'), time(at(16), 'Quince, fetch the second car')], { kind: 'HIKE', route: route(20, { towns: towns([0, 'Quince'], [20, 'Copperton']) }) }), [[at(8), 'km 0'], [at(10), 'km 4'], [at(15), 'there'], [at(17), 'there']]],

  // something fixed behind the way
  ['a train home', ride(50, [time(at(8), 'Leave the campsite'), train(at(17), at(20), 'Train home')]), [[at(17, 1), 'there'], [at(20, 30), 'there']]],
  ['home', ride(50, [time(at(8), 'Leave the campsite'), time(at(21), 'Home')]), [[at(21, 30), 'there']]],
  ['the end is over whatever was set long before', ride(10, [time(at(9), 'Leave'), train(at(10, 20), at(18)), time(at(21, 30), 'Home by car')], { kind: 'TRAVEL' }), [[at(21, 40), 'there'], [at(21, 40), 'there', { km: 4, kmAt: at(9, 20) }], [at(9, 50), 'km 7', { km: 4, kmAt: at(9, 20) }]]],

  // the kilometer that was set
  ['a set kilometer is known at its moment, and one goes on from it', ride(80, []), [[at(11), 'km 20', { km: 20, kmAt: at(11) }], [at(12), 'km 41', { km: 20, kmAt: at(11) }], [at(15), 'perhaps there, from km 20', { km: 20, kmAt: at(11) }], [at(9), 'there', { km: 80, kmAt: at(9) }]]],
  ['it counts more than an arrival before it', ride(40, [time(at(8), 'Leave'), time(at(12), 'At the campsite')], {}, true), [[at(13), 'km 15', { km: 15, kmAt: at(13) }], [at(16), 'perhaps there, from km 15', { km: 15, kmAt: at(13) }]]],
  ['a place behind it is passed, one ahead is reached as planned', ride(80, [time(at(8), 'Leave'), atKm(at(10), 20, 'Mill'), atKm(at(12), 60, 'Lock')]), [[at(10), 'km 40', { km: 40, kmAt: at(10) }], [at(11), 'km 50', { km: 40, kmAt: at(10) }], [at(12), 'km 60', { km: 40, kmAt: at(10) }]]],
  ['but not one nobody can be at by then', ride(80, [time(at(8), 'Leave'), atKm(at(12), 60, 'Lock'), time(at(21), 'Home')]), [[at(12), 'km 11', { km: 10, kmAt: at(11, 50) }], [at(21), 'there', { km: 10, kmAt: at(11, 50) }]]],
  ['set before the train, it stays until the way begins', ride(50, [train(at(6), at(11))]), [[at(10), 'km 0', { km: 0, kmAt: at(5) }], [at(12), 'km 21', { km: 0, kmAt: at(5) }]]],

  // late
  ['late moves the start that is guessed', ride(80, []), [[at(10), 'km 10', { late: 60, lateAt: at(10) }]]],
  ['and the one after a morning train that is gone', ride(50, [train(at(6), at(11, 20))]), [[at(12, 30), 'km 3', { late: 60, lateAt: at(12) }]]],
  ['but the train takes up what was told before it', ride(50, [train(at(6), at(11, 20))]), [[at(12, 30), 'km 24', { late: 15, lateAt: at(5) }]]],
  ['and the one at a time that has passed', ride(80, [time(at(8), 'Leave')]), [[at(10), 'km 21', { late: 60, lateAt: at(10) }]]],
  ['and what comes after the last kilometer', ride(130, [time(at(6), 'Leave'), atKm(at(12), 100, 'Owl Rock')]), [[at(12, 45), 'km 105', { late: 30, lateAt: at(12, 45) }]]],
  ['one is not behind a boat that was missed', ride(60, [time(at(8), 'Leave'), fixed(at(10), 'Boat', { alongMeters: 20_000, beThereBy: at(10), wayMinutes: 60, leaveFrom: 0, arrivesAt: at(11) }), atKm(at(13), 60, 'At the campsite')]), [[at(14), 'km 20', { late: 90, lateAt: at(8) }]]],
];

describe('where one is when', () => {
  it.each(CASES)('%s', (_, planned, cases) => {
    expect(cases.map(([when, , choice]) => where(planned, when, choice))).toEqual(cases.map(([, expected]) => expected));
  });
  it('kilometers never run back, and there is one only on the way', () => {
    for (const [name, planned, cases] of CASES) {
      for (const choice of [{}, ...cases.flatMap(([, , one]) => one ?? [])]) {
        let last = 0;
        for (let minute = Math.max(choice.kmAt ?? 0, choice.lateAt ?? 0); minute < 1440; minute++) {
          const { km, isUnknown } = positionOf(roadDays([planned], {})[0], choice, minute);
          const reached = isUnknown ? planned.route!.distanceMeters / 1000 : km;
          expect(reached, `${name} at ${minute}`).toBeGreaterThanOrEqual(last);
          last = reached;
        }
      }
    }
  });
});

describe('what the card says of it', () => {
  it('in the evening after the train home, or at home, one is there', () => {
    expect(card(ride(50, [time(at(8), 'Leave the campsite'), train(at(17), at(20), 'Train home')]), at(20, 30)).what).toBe('You are there. Nothing else today.');
    expect(card(ride(50, [time(at(8), 'Leave the campsite'), time(at(21), 'Home')]), at(21, 30)).what).toBe('You are there. Nothing else today.');
    const travel = ride(10, [time(at(9), 'Leave'), train(at(10, 20), at(18)), time(at(21, 30), 'Home by car')], { kind: 'TRAVEL' });
    expect(card(travel, at(21, 40), { km: 4, kmAt: at(9, 20) }).what).toBe('You are there.');
  });
  it('a guess names the last place that is known', () => {
    const far = ride(130, [time(at(6), 'Leave'), atKm(at(12), 100, 'Owl Rock')]);
    expect(card(far, at(13, 40)).lines).toEqual(['Are you? Slide to where you are, below. From km 100, the last one known, it is 30 km, about 1 h 30 of riding.']);
    expect(card(ride(20, [train(at(6), at(11))], { kind: 'TRAVEL' }), at(20)).what).toBe('By now you could be there');
  });
  it('a day without a way is there only after a time that says so', () => {
    const plain = (kind: PlanDay['kind'], ...times: PlanTime[]) => card(day(1, { kind, versions: [version('The plan', times, { endsThere: false })] }), at(23)).what;
    expect([plain('TRAVEL', time(at(15), 'Leave'), train(at(17), at(22))), plain('TRAVEL', time(at(15), 'Leave')), plain('REST', time(at(10), 'Museum'))]).toEqual(['You are there.', 'Nothing else today.', 'Nothing else today.']);
  });
  it('near the train at the end nobody is told to hurry for what is only rounded', () => {
    const planned = ride(50, [time(at(8), 'Leave'), train(at(17), at(20), 'Train', { isRestOfRide: true, beThereBy: at(16, 50) })]);
    expect(card(planned, at(16, 46)).lines).toEqual(['Be there by **16:50**.', '1 km to go, about 5 min, if you are at the kilometer below.']);
    expect(card(planned, at(16, 55)).lines).toEqual(['Be there by **16:50**.']);
    // 12 km and 35 minutes before one has to be there, and two minutes later
    for (const minute of [at(16, 15), at(16, 17), at(16, 30)]) expect(card(planned, minute, { km: 38, kmAt: at(16, 15) }).isBad).toBe(false);
    for (const minute of [at(16, 16), at(16, 30), at(16, 46)]) expect(card(planned, minute, { km: 38, kmAt: at(16, 16) }).isBad).toBe(true);
  });
  it('nobody is on a train that left without them', () => {
    const planned = ride(50, [time(at(8), 'Leave'), train(at(17), at(20), 'Train', { isRestOfRide: true })]);
    for (const minute of [at(16, 50), at(17, 10), at(19)]) expect(card(planned, minute, { km: 20, kmAt: at(16, 50) })).toMatchObject({ label: 'Too late for this one', isBad: true });
    expect(card(planned, at(17, 10), { km: 20, kmAt: at(14) }).label).toBe('On the way');
    const unmarked = ride(50, [time(at(8), 'Leave'), train(at(17), at(20))]);
    expect(card(unmarked, at(17, 10), { km: 20, kmAt: at(16, 50) })).toMatchObject({ label: 'To go', big: '23 km' });
  });
});

describe('late for a train one still makes', () => {
  const planned = ride(50, [time(at(8), 'Leave'), atKm(at(16, 50), 50, 'At the station'), train(at(17, 10), at(20), 'Train', { beThereBy: at(17), wayMinutes: 145, leaveFrom: 0 })]);
  const late = { late: 60, lateAt: at(8, 30) };
  it('what comes before it is not later than the train', () => {
    expect(card(planned, at(17, 20), late)).toMatchObject({ label: 'On the way', big: '20:00' });
    expect(where(planned, at(17, 20), late)).toBe('there');
    expect(moved(roadDays([planned], {})[0], late, at(9), null).times.map((one) => one.at)).toEqual([at(9), at(17, 10), at(17, 10)]);
  });
  it('not in its first minutes either', () => {
    const plain = ride(50, [time(at(8), 'Leave'), time(at(16, 50), 'At the station'), train(at(17, 10), at(20))]);
    expect(card(plain, at(17, 12), late)).toMatchObject({ label: 'On the way', big: '20:00' });
  });
  it('nor when that is told on the train', () => expect(card(planned, at(17, 20), { late: 60, lateAt: at(17, 15) })).toMatchObject({ label: 'On the way', big: '20:00' }));
  it('and it is not called late when it stays as planned', () => {
    const tight = ride(50, [time(at(8), 'Leave'), atKm(at(17, 10), 50, 'At the station'), train(at(17, 10), at(20), 'Train', { beThereBy: at(17), wayMinutes: 145, leaveFrom: 0 })]);
    expect(moved(roadDays([tight], {})[0], late, at(9), null).times.map((one) => [one.at, one.isLate])).toEqual([[at(9), true], [at(17, 10), false], [at(17, 10), false]]);
  });
});

it('late is said as long as it moves something', () => {
  const isLate = (planned: PlanDay, minute: number, choice: DayChoice) => positionOf(roadDays([planned], {})[0], choice, minute).isLate;
  const late = { late: 60, lateAt: at(12) };
  expect(isLate(ride(50, [train(at(6), at(11, 20))]), at(12, 30), late)).toBe(true);
  expect(isLate(ride(50, [train(at(6), at(11, 20))]), at(12, 30), { late: 15, lateAt: at(5) })).toBe(false);
  expect(isLate(ride(50, []), at(12, 30), { ...late, km: 20, kmAt: at(12, 10) })).toBe(false);
});
