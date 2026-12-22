import { describe, expect, it } from 'vitest';
import { ageText, distance, groups, nextOpen, repeatText, whenText, type AgendaEntry } from './agenda.ts';

const entry = (id: string, date: string, definition: object = {}, status = 'OPEN'): AgendaEntry => ({ id, title: id, date, status, definition });

describe('the next open day of each reminder', () => {
  it('lists a repeating one once, on its first open day', () => {
    const daily = [entry('daily', '2031-05-01', {}, 'DONE'), entry('daily', '2031-05-03'), entry('daily', '2031-05-02')];
    expect(nextOpen([...daily, entry('once', '2031-05-01')]).map((e) => [e.id, e.date])).toEqual([['once', '2031-05-01'], ['daily', '2031-05-02']]);
  });

  it('puts the ones for a whole day first, then by time', () => {
    const day = '2031-05-01';
    expect(nextOpen([entry('b', day, { time: '18:00' }), entry('a', day, { time: '09:30' }), entry('c', day)]).map((e) => e.id)).toEqual(['c', 'a', 'b']);
  });
});

it('groups by how near the day is, then by month', () => {
  const days = ['2031-04-30', '2031-05-01', '2031-05-02', '2031-05-08', '2031-05-09', '2031-06-01', '2032-05-09'];
  expect(groups(days.map((d) => entry(d, d)), '2031-05-01').map((g) => [g.name, g.entries.length])).toEqual([
    ['Overdue', 1], ['Today', 1], ['Next 7 days', 2], ['May 2031', 1], ['June 2031', 1], ['May 2032', 1],
  ]);
});

it.each([
  [undefined, null],
  ['15 3 *', 'every year'],
  ['L 2 *', 'every year'],
  ['11 * *', 'every month'],
  ['L * *', 'every month, on its last day'],
  ['* * *', 'every day'],
  ['* * 1-5', 'every weekday'],
  ['* * 5', 'every Friday'],
  ['* * 0', 'every Sunday'],
  ['1,15 * *', 'repeats (1,15 * *)'],
])('says how %s repeats', (repeat, words) => expect(repeatText({ repeat })).toBe(words));

it('says when, how often and which age', () => {
  expect(whenText(entry('a', '2031-05-01', { time: '10:30', repeat: '1 5 *', ageFrom: 1991 }))).toBe('Thu 1 May, 10:30 · every year · turns 40');
  expect(whenText(entry('a', '2031-05-01'))).toBe('Thu 1 May');
  expect(ageText(null, '2031-05-01')).toBeNull();
});

it('says how far the day is', () => {
  expect(distance('2031-04-29', '2031-05-01')).toEqual({ text: '2 days over', tone: 'bad' });
  expect(distance('2031-05-01', '2031-05-01')).toEqual({ text: 'today', tone: 'warn' });
  expect(distance('2031-05-02', '2031-05-01')).toEqual({ text: 'tomorrow', tone: 'plain' });
});
