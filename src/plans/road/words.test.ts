import { expect, it } from 'vitest';
import { at, time, withTimes } from './made.ts';
import { climbWords, clock, duration, numbersOf, soon, sourceText, titleOf, zoneText } from './words.ts';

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
  const day = withTimes([time(at(9), 'Boat', { phone: '+33 1 99 00 11 22' }), time(at(12), 'Boat back', { phone: '+33199001122' }), time(at(13), 'Taxi', { phone: '+33 1 99 00 12 34/35' })], {
    night: { name: 'Camping', text: null, url: null, phone: '+33 1 99 00 33 44', season: null, isBooked: false },
    notes: [{ what: 'Keys', note: 'Call [the office](tel:+33199005566) or +33 1 99 00 77 88 before 18:00.' }],
  });
  expect(numbersOf(day).map(({ name, address }) => [name, address])).toEqual([['Boat', 'tel:+33199001122'], ['Taxi', null], ['Camping', 'tel:+33199003344'], ['the office', 'tel:+33199005566'], ['Keys', 'tel:+33199007788'], ['Emergency', 'tel:112']]);
});

it('names a number of a note by what stands before it on its line', () => {
  const names = (...lines: string[]) => numbersOf(withTimes([], { notes: [{ what: 'Phone numbers', note: lines.join('\n') }] })).slice(0, -1).map(({ name, phone }) => [name, phone]);
  expect(names('The Goose Inn, Millő: [+33 1 99 00 11 22](tel:+33199001122)', 'Shop of the abbey: +33 1 99 00 33 44', 'Hunting, all week: call +33 (0)1 99 00 55 66.')).toEqual([
    ['The Goose Inn, Millő', '+33 1 99 00 11 22'], ['Shop of the abbey', '+33 1 99 00 33 44'], ['Hunting, all week', '+33 (0)1 99 00 55 66'],
  ]);
  // more about it in between, a link before it, a second number, and **bold** words
  expect(names('[Owl Café](https://owl.example.com/a_(b)): Fridays and Saturdays from 12 to 20. Good after the walk. +33 1 99 00 11 22', '**The lock**: +33 1 99 00 33 44 or +33 1 99 00 55 66')).toEqual([
    ['Owl Café', '+33 1 99 00 11 22'], ['The lock', '+33 1 99 00 33 44'], ['The lock', '+33 1 99 00 55 66'],
  ]);
  // no name there
  expect(names('It has few places for bikes, so ask some days before you go: +33 1 99 00 11 22', 'Call +33 1 99 00 33 44')).toEqual([['Phone numbers', '+33 1 99 00 11 22'], ['Phone numbers', '+33 1 99 00 33 44']]);
});

it('takes of a note the number and nothing that stands behind it', () => {
  const found = (note: string) => numbersOf(withTimes([], { notes: [{ what: 'Inn', note }] })).slice(0, -1).map(({ phone, address }) => [phone, address]);
  const number = [['+36 30 123 4567', 'tel:+36301234567']];
  for (const behind of ['(8:00-16:00)', '(2027)', '(9-17)', '- 24/7', '24/7', '8:00-16:00', '8.00-16.00', '9-17', '9–17', '9 - 17', '8h-16h', '10h', '2027-05-06', '8 places', ', 12 places', '/ ask for Goose', '. 12 places']) expect(found(`Inn: +36 30 123 4567 ${behind}`), behind).toEqual(number);
  expect(found('+33 1 99 00 12 34 - 24/7')).toEqual([['+33 1 99 00 12 34', 'tel:+33199001234']]);
  expect(found('+33-3-88-12-34-56 (9-17)')).toEqual([['+33-3-88-12-34-56', 'tel:+33388123456']]);
  for (const between of [' / ', '/', ' or ', ', ']) expect(found(`+36 30 123 4567${between}06 30 765 4321, 9-17`), between).toEqual([...number, ['06 30 765 4321', 'tel:06307654321']]);
  expect(found('+33 1 99 00 12 34/35')).toEqual([['+33 1 99 00 12 34/35', null]]);
  // the last digits may be those of the number: nothing is cut off
  expect(['+49 151 2345 2015', '+49 151 2345 1978 (9-17)', '+43 664 1234 2015'].flatMap(found).map(([, address]) => address)).toEqual(['tel:+4915123452015', 'tel:+4915123451978', 'tel:+4366412342015']);
});

it('shows all of what it can not read in a note, and no stump of it', () => {
  const found = (note: string) => numbersOf(withTimes([], { notes: [{ what: 'Inn', note }] })).slice(0, -1).map(({ phone, address }) => [phone, address]);
  for (const text of [
    '+33 1 99 00 12 34–35', '+36 30 123 45 67–68', '+385 1 4577 123–124', '+39 0471 12 34 56–57', '+39 0471 123456–57', '+33 1 99 00 12 34x5', '+36 30 123 45 67h', '+33 1 99 00 12 10-12', '+36 30 123 4567 2027', '+36 30 123 4567 12',
    '+33 1.99.00.12.34', '+39 0471.123456', '(+36) 30 123 4567', '(+36 30) 123 4567',
  ]) expect(found(`Inn: ${text}, all week`), text).toEqual([[text, null]]);
  expect(found('Inn (+36 30 123 4567). Climb +300 m, from +5 to +12 degrees')).toEqual([['+36 30 123 4567', 'tel:+36301234567']]);
});

it('offers both numbers of one field', () => {
  expect(numbersOf(withTimes([time(at(9), 'Taxi', { phone: '1818 / 1819' })])).map(({ name, address }) => [name, address])).toEqual([['Taxi', 'tel:1818'], ['Taxi', 'tel:1819'], ['Emergency', 'tel:112']]);
});

it('how far up a way goes, and down where its heights are known', () => {
  const words = (climbMeters: number, ...heights: number[]) => climbWords({ climbMeters, heights, alongMeters: heights.map((_, i) => i * 1000) }).join(', ');
  expect([words(1260, 300, 180), words(260), words(260, 100, 360), words(0, 400, 100), words(0)]).toEqual(['1 260 m up, 1 380 m down', '260 m of climbing', '260 m of climbing', '300 m down', '']);
});
