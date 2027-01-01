import { expect, it } from 'vitest';
import { at, time, withTimes } from './made.ts';
import { clock, duration, numbersOf, soon, sourceText, titleOf, zoneText } from './words.ts';

it('writes minutes as clocks, lengths and how soon', () => {
  expect([clock(at(8, 5)), clock(1470), clock(-30), clock(0)]).toEqual(['8:05', '0:30', '23:30', '0:00']);
  expect([duration(45), duration(60), duration(135)]).toEqual(['45 min', '1 h', '2 h 15']);
  expect([soon(0), soon(-5), soon(1), soon(20), soon(60), soon(125)]).toEqual(['now', 'now', 'in 1 minute', 'in 20 minutes', 'in 1 h', 'in 2 h 5']);
});

it('names zones and days', () => {
  expect([zoneText('Europe/London'), zoneText('America/New_York'), zoneText('America/Argentina/Buenos_Aires')]).toEqual(['London time', 'New York time', 'Buenos Aires time']);
  expect([titleOf({ title: null, number: 3 }), titleOf({ title: 'Mill – Pass', number: 3 })]).toEqual(['Day 3', 'Mill\u00a0– Pass']);
});

it('says what nobody confirmed', () => {
  expect(sourceText({ source: null, doubt: null }, '2031')).toBeNull();
  expect(sourceText({ source: 'an old timetable', doubt: null }, '2031')).toBe('For 2031 not confirmed: an old timetable.');
  expect(sourceText({ source: 'an old timetable', doubt: 'One a day.' }, '2031')).toBe('Not confirmed: an old timetable. One a day.');
});

it('lists everybody to call once, and the emergency number', () => {
  const day = withTimes([time(at(9), 'Boat', { phone: '+33 1 99 00 11 22' }), time(at(12), 'Boat back', { phone: '+33199001122' }), time(at(13), 'Taxi', { phone: 'ask there' })], {
    night: { name: 'Camping', text: null, url: null, phone: '+33 1 99 00 33 44', season: null, isBooked: false },
    notes: [{ what: 'Keys', note: 'Call [the office](tel:+33199005566) or +33 1 99 00 77 88 before 18:00.' }],
  });
  expect(numbersOf(day).map(({ name, address }) => [name, address])).toEqual([['Boat', 'tel:+33199001122'], ['Camping', 'tel:+33199003344'], ['Keys', 'tel:+33199005566'], ['Keys', 'tel:+33199007788'], ['Emergency', 'tel:112']]);
});
