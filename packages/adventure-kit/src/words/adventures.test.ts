import { expect, it, test } from 'vitest';
import { daysText, listed, percent, spanOf, stagesText } from './adventures.ts';

test('the days of a trip in words', () => {
  expect(spanOf('2026-05-01', '2026-05-09')).toBe('1 to 9 May 2026');
  expect(spanOf('2026-04-28', '2026-05-03')).toBe('28 April to 3 May 2026');
  expect(spanOf('2026-12-30', '2027-01-02')).toBe('30 December 2026 to 2 January 2027');
  expect(spanOf('2026-05-01', '2026-05-01')).toBe('1 May 2026');
  expect(spanOf('2026-05-01', null)).toBe('Since 1 May 2026');
  expect(daysText('2026-04-28', '2026-05-03')).toBe('6 days');
  expect(daysText('2026-05-01', '2026-05-01')).toBe('1 day');
});

it('never calls a begun trail 0% or an unfinished one 100%', () => {
  expect([percent(0, 100), percent(0.1, 100), percent(26.4, 100), percent(99.9, 100), percent(100, 100), percent(5, 0)]).toEqual(['0%', '1%', '26%', '99%', '100%', '0%']);
});

it('lists things and stages', () => {
  expect([listed([]), listed([1]), listed([1, 2, 5])]).toEqual(['', '1', '1, 2 and 5']);
  expect([stagesText([4]), stagesText([4, 5]), stagesText([])]).toEqual(['Stage 4', 'Stages 4 and 5', 'Beside the trail']);
});
