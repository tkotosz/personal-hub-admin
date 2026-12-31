import { describe, expect, it } from 'vitest';
import { gramsText, typedGrams, weightProblem, weightText } from './weights.ts';

describe('a weight as it is typed', () => {
  it.each([
    ['650', 650],
    [' 650 g ', 650],
    ['1 200', 1200],
    ['1,25 kg', 1250],
    ['0.4KG', 400],
    ['12.6', 13],
    ['1.200 kg', 1200],
    ['1000 kg', 1_000_000],
  ])('%s is %i g', (text, grams) => {
    expect(typedGrams(text)).toBe(grams);
    expect(weightProblem(text)).toBe('');
  });
  it.each(['', 'light', '-5', '0', '0.2', '1.2.3', '5 lb', '1001 kg', '1.200', '1,200 g'])('%s is none', (text) => {
    expect(typedGrams(text)).toBeNull();
  });
  it('says what is wrong with it, not that nothing is typed yet', () => {
    expect(weightProblem('0,2')).toMatch(/^From 1 g/);
    expect(weightProblem(' ')).toBe('');
  });
});

it('is written in grams, then in kilograms', () => {
  expect([1, 999, 1000, 1254, 9990, 9996, 12_430].map(gramsText)).toEqual(['1 g', '999 g', '1.00 kg', '1.25 kg', '9.99 kg', '10.0 kg', '12.4 kg']);
  expect(weightText({ grams: 743, from: 'SCALE' })).toBe('743 g, weighed');
  expect(weightText({ grams: 1180, from: 'MAKER' })).toBe('1.18 kg, from the maker');
});
