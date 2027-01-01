import { expect, test } from 'vitest';
import { joined, levelsOf, namesAt, nearest, stepOf } from './heights.ts';

test('the levels are as far apart as the heights ask for, and a flat way looks flat', () => {
  expect(levelsOf([205, 212])).toEqual({ from: 200, to: 315, step: 100 });
  expect(levelsOf([40, 690])).toMatchObject({ from: 0, step: 500 });
  expect(levelsOf([-3, 300])).toMatchObject({ from: -200, step: 200 });
});

test('the kilometers have room', () => {
  expect([[20, 1000], [50, 800], [50, 390], [100, 390], [300, 390]].map(([km, width]) => stepOf(km, width))).toEqual([5, 10, 20, 50, 100]);
});

test('the place nearest to a distance, before the start and behind the end too', () => {
  expect([-5, 0, 140, 160, 900].map((meters) => nearest([0, 100, 200, 300], meters))).toEqual([0, 0, 1, 2, 3]);
  expect(nearest([0], 50)).toBe(0);
});

test('names stand in two rows, within the drawing, and one without room is left out', () => {
  const at = namesAt([{ x: 50, text: 'Copperton' }, { x: 70, text: 'Three Geese' }, { x: 90, text: 'Dovetail' }, { x: 390, text: 'Marmalade' }], 44, 400);
  expect(at.map(({ text, row }) => [text, row])).toEqual([['Copperton', 0], ['Three Geese', 1], ['Marmalade', 0]]);
  expect(at[0].left).toBe(44);
  expect(at[2].left + 'Marmalade'.length * 6.8).toBeCloseTo(400);
});

test('the days one after the other', () => {
  expect(joined([{ number: 1, along: [0, 100], heights: [1, 2] }, { number: 3, along: [0, 50], heights: [3, 4] }])).toEqual({ along: [0, 100, 100, 150], heights: [1, 2, 3, 4], parts: [{ number: 1, from: 0, to: 100 }, { number: 3, from: 100, to: 150 }] });
});
