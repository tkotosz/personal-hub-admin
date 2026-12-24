import { expect, it } from 'vitest';
import { amountText, kcalText, missingText, timesText, typedNumber } from './words.ts';

it('writes amounts as they are measured', () => {
  expect(amountText(150, 'GRAM')).toBe('150 g');
  expect(amountText(33.33, 'GRAM')).toBe('33.3 g');
  expect(amountText(1, 'PIECE')).toBe('1 piece');
  expect(amountText(2, 'PIECE')).toBe('2 pieces');
  expect(amountText(0.5, 'PORTION')).toBe('half a portion');
  expect(amountText(0.25, 'PORTION')).toBe('0.25 portions');
});

it('writes how many of a usual meal', () => {
  expect(timesText(2, 'Coffee')).toBe('2 × Coffee');
  expect(timesText(0.5, 'Coffee')).toBe('0.5 × Coffee');
  expect(timesText(1, 'Coffee')).toBe('Coffee');
});

it('writes calories whole', () => expect(kcalText(1234.6)).toBe('1,235 kcal'));

it('names what is not entered yet', () => {
  expect(missingText([])).toBeNull();
  expect(missingText(['DINNER'])).toBe('Dinner not entered yet');
  expect(missingText(['BREAKFAST', 'LUNCH', 'DINNER'])).toBe('Breakfast, lunch and dinner not entered yet');
});

it('reads a number as it is typed', () => {
  expect(typedNumber(' 1,5 ')).toBe(1.5);
  expect(typedNumber('0')).toBeNull();
  expect(typedNumber('0', true)).toBe(0);
  expect(typedNumber('')).toBeNull();
});
