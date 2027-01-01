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
  for (const behind of ['(8:00-16:00)', '(2027)', '(9-17)', '- 24/7', '24/7', '8:00-16:00', '8.00-16.00', '9-17', '9–17', '9 - 17', '8h-16h', '10h', '2027-05-06', '8 places', ', 12 places', '/ ask for Goose', '. 12 places', '2027', '12', '12 places', '(5678)', '/ 4000 Ft', '/8', '- 765 4321', '765 4321']) expect(found(`Inn: +36 30 123 4567 ${behind}`), behind).toEqual(number);
  expect(found('+33 1 99 00 12 34 - 24/7')).toEqual([['+33 1 99 00 12 34', 'tel:+33199001234']]);
  expect(found('+33-3-88-12-34-56 (9-17)')).toEqual([['+33-3-88-12-34-56', 'tel:+33388123456']]);
  for (const between of [' / ', '/', ' or ', ', ']) expect(found(`+36 30 123 4567${between}06 30 765 4321, 9-17`), between).toEqual([...number, ['06 30 765 4321', 'tel:06307654321']]);
  for (const range of ['+33 1 99 00 12 34/35', '+33 1 99 00 12 34–35', '+33 1 99 00 12 34-35']) expect(found(range), range).toEqual([['+33 1 99 00 12 34', 'tel:+33199001234']]);
  // the last digits may be those of the number: nothing is cut off
  expect(['+49 151 2345 2015', '+49 151 2345 1978 (9-17)', '+43 664 1234 2015'].flatMap(found).map(([, address]) => address)).toEqual(['tel:+4915123452015', 'tel:+4915123451978', 'tel:+4366412342015']);
});

it('shows all of what it can not read in a note, and no stump of it', () => {
  const found = (note: string) => numbersOf(withTimes([], { notes: [{ what: 'Inn', note }] })).slice(0, -1).map(({ phone, address }) => [phone, address]);
  for (const text of [
    '+39 0471 12 34 56–57', '+39 0471 123456–57', '+33 1 99 00 12 34x5', '+36 30 123 45 67h',
    '(+36) 30 123 4567', '(+36 30) 123 4567',
  ]) expect(found(`Inn: ${text}, all week`), text).toEqual([[text, null]]);
  expect(found('Inn (+36 30 123 4567). Climb +300 m, from +5 to +12 degrees')).toEqual([['+36 30 123 4567', 'tel:+36301234567']]);
});

const inNote = (note: string) => numbersOf(withTimes([], { notes: [{ what: 'Inn', note }] })).slice(0, -1).map(({ name, phone, address }) => [name, phone, address]);

it('takes no count behind a number for its end, and no end for a count', () => {
  // it is as long as it has to be without the last group, or only with it
  for (const [note, phone] of [['+36 30 123 456 7', '+36 30 123 456 7'], ['+39 335 123 456 7', '+39 335 123 456 7'], ['+41 81 123 45 67', '+41 81 123 45 67'], ['+385 51 12 34 56', '+385 51 12 34 56'], ['+386 41 123 456 8 places', '+386 41 123 456'], ['+385 98 1234 567 9-17', '+385 98 1234 567'], ['+36 30 123 4567 - 12 places', '+36 30 123 4567'], ['+36 30 123 4567 – 120 places', '+36 30 123 4567'], ['+36 30 123 4567 2nd floor', '+36 30 123 4567'], ['+43 664 1234567 (9-17)', '+43 664 1234567'], ['+43 664 1234567 8:00-16:00', '+43 664 1234567'], ['+386 41 123 456 24 places', '+386 41 123 456'], ['+386 4 123 45 67 15', '+386 4 123 45 67'], ['+41 81 123 45 67 24 h', '+41 81 123 45 67']])
    expect(inNote(note), note).toEqual([['Inn', phone, `tel:${phone.replaceAll(' ', '')}`]]);
  // either way, or not for sure
  for (const text of [
    '+39 051 123456 12', '+43 5574 1234 10', '+43 5574 1234 - 100', '+43 5574 1234/100', '+43 664 1234567 - 24/7', '+43 664 123 456 7', '+43 664 12 34 56 7', '+49 89 12 34 56 7', '+49 151 2345678 9-17', '+49 151 23456 - 24', '+49 151 234 (2027)', '+49 151 234 (5678)',
    '+385 51 123 456 7', '+44 1763 12345 6', '+353 86 123 4567 8.00',
  ]) expect(inNote(`Inn: ${text} places`), text).toEqual([['Inn', text, null]]);
  for (const between of [' / ', '/']) expect(inNote(`Taxi: +36 1 234 5678${between}06 1 234 5679 24 h`), between).toEqual([['Taxi', '+36 1 234 5678', 'tel:+3612345678'], ['Taxi', '06 1 234 5679', 'tel:0612345679']]);
});

it('reads on over every separator in a note', () => {
  for (const text of ['+49 151 234  5678', '+49 151 234\u00a05678', '+49 151 234\u20115678', '+49 151-234-5678', '+49 151\u2010234  5678', '+49.151.234.5678', '+49 (0)151  234 5678', '+49 (0) 151 2345678']) expect(inNote(`Inn: ${text}, all week`).map(([, , address]) => address), text).toEqual(['tel:+491512345678']);
  expect(inNote('+39 0471 123\u00a0456')).toEqual([['Inn', '+39 0471 123 456', 'tel:+390471123456']]);
  expect(inNote('+36 30 123\u20114567')).toEqual([['Inn', '+36 30 123-4567', 'tel:+36301234567']]);
  expect(['+33 1.99.00.12.34', '+39 0471.123456', '+36 (30) 123-4567'].flatMap(inNote).map(([, , address]) => address)).toEqual(['tel:+33199001234', 'tel:+390471123456', 'tel:+36301234567']);
  for (const text of ['+49 151 / 2345678', '+49 151 234 / 35', '+49 151 234 – 5678', '+49 151 234 - 5678', '+36 30 (123) 4567', '+36301234567x5', '+43 0664 1234567']) expect(inNote(text), text).toEqual([['Inn', text, null]]);
});

it('takes no amount for a number', () => {
  for (const note of ['Cleaning: +10 000-12 000 Ft', '+10 000/15 000 Ft per night', '+20 500 – 30 500 HUF', '+10.000-15.000 Ft', 'Climb +1 200-1 500 m']) expect(inNote(note), note).toEqual([]);
  for (const note of ['Breakfast: +20 500 - 30 500 per night', '+20 500-30 500 Ft', '+6250 - 7250 Ft', '+5250 \u2212 6250 Ft', '+20 500 € a night', '+20500-30500 EUR', '+20 500 euro']) expect(inNote(note), note).toEqual([]);
  expect(inNote('+20 500-30 500 per night')).toEqual([['Inn', '+20 500-30 500', null]]);
  expect(inNote('Inn: +36 30 123 4567, 10 000 Ft')).toEqual([['Inn', '+36 30 123 4567', 'tel:+36301234567']]);
});

it('takes no climb and descent for a number', () => {
  for (const dash of [' -', ' - ', '-', ' \u2212', ' – ', ' / ', '/', ' ']) for (const up of ['+2050', '+1250', '+2340', '+340', '+3655']) expect(inNote(`Climb: ${up}${dash}1980 m, ${up}${dash}12 345 m`), up + dash).toEqual([]);
  expect(inNote('(+2050) 1980 m')).toEqual([]);
});

it('takes only a whole word behind an amount for what it is of', () => {
  for (const phone of ['+420 601 123 456', '+48 501 123 456', '+421 905 123 456']) for (const behind of ['Eurotaxi', 'Euro Taxi', 'M. Novak', 'km 12', '€20 to the station', 'm', 'Ft', '200 m'])
    expect(inNote(`Taxi: ${phone} ${behind}`), phone + behind).toEqual([['Taxi', phone, `tel:${phone.replaceAll(' ', '')}`]]);
  for (const behind of ['Eurotaxi', 'M. Novak', 'km 12', '€20 to the station']) expect(inNote(`Taxi: +43 664 123 456 ${behind}`), behind).toEqual([['Taxi', '+43 664 123 456', 'tel:+43664123456']]);
  expect(inNote('Inn: +43 5574 1234 100 m from the lake')).toEqual([['Inn', '+43 5574 1234 100', null]]);
});

it('takes no half of a number with slashes', () => {
  for (const text of ['+39/0471/123456', '+39/0471 123456', '+39/0471-123456', '+43/0664/1234567', '+49/0151/2345678', '+385/051/123-456', '+44/020 7946 0958', '+36/30/123-4567']) expect(inNote(`Inn: ${text}`), text).toEqual([['Inn', text, null]]);
});

it('takes no number without its country for one, but the 06 of Hungary with its full length', () => {
  const number = ['Camp', '+36 30 123 4567', 'tel:+36301234567'];
  for (const behind of ['01 99 00 12 35', '0471 123456', '01/05 - 30/09/2027', '01-05 - 30-09-2027', '01/05-30/09/2027', '06 30 123 456', '06:30-12:00', '30 765 4321']) for (const between of [', ', ' / ', ' or '])
    expect(inNote(`Camp: +36 30 123 4567${between}${behind}`), between + behind).toEqual([number]);
  for (const between of [', ', ' / ', '/', ' or ']) expect(inNote(`Inn: +39 0471 123456${between}0471 654321`), between).toEqual([['Inn', '+39 0471 123456', 'tel:+390471123456']]);
  for (const phone of ['+36 30/123-4567', '+36-30/123-4567', '+3630/1234567', '+3630 1234567', '+361 234 5678', '06-30/123-4567', '06 1/234-5678']) expect(inNote(`Inn: ${phone}, 9-17`), phone).toEqual([['Inn', phone, `tel:${phone.replace(/[^\d+]/g, '')}`]]);
  for (const hours of ['Shop: 06-22 07-21 08-20', 'Shop: 06-22 08-20 09-18', 'Market: 06-25 10-18 50 €', 'Bus: 06 25 45 07 25 45', 'Bus: 06 22 34 46 58 past the hour', 'Bus: 06 22 34 46']) expect(inNote(hours), hours).toEqual([]);
  expect(inNote('Inn: +43 664 1234567 / 06 30 123 4567')).toEqual([['Inn', '+43 664 1234567', 'tel:+436641234567'], ['Inn', '06 30 123 4567', 'tel:06301234567']]);
  for (const note of ['Beach bar: 10-18, 01/05 - 30/09/2027', 'Museum: 9-16, 08-12 / 14-18', '0471 123456', '06 30 123 456', '06/30/123-4567', '06 30 - 123 4567', '06-12-2026 10 am', '06.12.2026 10 places', 'Open 06.21-08.31 9-17', 'Open 06.20 9-17, 1000 Ft', 'On 2027-06-20 123 4567', 'https://inn.example/06301234567?a=+36301234567', 'No. 106301234567']) expect(inNote(note), note).toEqual([]);
  for (const phone of ['06 30 123 4567', '06-30-123-4567', '06 (30) 123 4567', '06 30 123-45-67', '06301234567', '06.30.123.4567', '06 1 234 5678', '06 74 123 456', '06 30 12 34 567']) expect(inNote(`Camp: ${phone}, 9-17`), phone).toEqual([['Camp', phone, `tel:${phone.replace(/\D/g, '')}`]]);
});

it('names a second number by what stands between the two', () => {
  const names = (note: string) => inNote(note).map(([name, phone]) => [name, phone]);
  expect(names('Anna: +36 30 123 4567, Bela: +36 20 765 4321')).toEqual([['Anna', '+36 30 123 4567'], ['Bela', '+36 20 765 4321']]);
  expect(names('Anna: 06 30 123 4567, Bela: 06 20 765 4321')).toEqual([['Anna', '06 30 123 4567'], ['Bela', '06 20 765 4321']]);
  expect(names('Ferry: +385 1 2345 678, taxi: +385 98 123 4567')).toEqual([['Ferry', '+385 1 2345 678'], ['Taxi', '+385 98 123 4567']]);
  for (const between of [' / ', ' or ', ', ', ', in the evening ']) expect(names(`Anna: 06 30 123 4567${between}06 20 765 4321`), between).toEqual([['Anna', '06 30 123 4567'], ['Anna', '06 20 765 4321']]);
});

it('shows the number of a link that can not be called', () => {
  for (const number of ['521012', '+36301234567/8', '+36(06)301234567']) expect(inNote(`[Taxi](tel:${number})`), number).toEqual([['Taxi', number, null]]);
  expect(inNote('[Taxi](tel:112/911)')).toEqual([['Taxi', '112', 'tel:112'], ['Taxi', '911', 'tel:911']]);
  expect(inNote('Taxi: [521 012](tel:521012)')).toEqual([['Taxi', '521012', null]]);
  expect(inNote('Taxi: [+43 664 12 34 56](tel:+43664123456)')).toEqual([['Taxi', '+43 664 12 34 56', 'tel:+43664123456']]);
});

it('offers both numbers of one field', () => {
  expect(numbersOf(withTimes([time(at(9), 'Taxi', { phone: '1818 / 1819' })])).map(({ name, address }) => [name, address])).toEqual([['Taxi', 'tel:1818'], ['Taxi', 'tel:1819'], ['Emergency', 'tel:112']]);
});

it('how far up a way goes, and down where its heights are known', () => {
  const words = (climbMeters: number, ...heights: number[]) => climbWords({ climbMeters, heights, alongMeters: heights.map((_, i) => i * 1000) }).join(', ');
  expect([words(1260, 300, 180), words(260), words(260, 100, 360), words(0, 400, 100), words(0)]).toEqual(['1 260 m up, 1 380 m down', '260 m of climbing', '260 m of climbing', '300 m down', '']);
});
