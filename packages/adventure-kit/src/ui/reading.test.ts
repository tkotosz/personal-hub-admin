import { expect, test } from 'vitest';
import { mosaicOf } from './mosaic.ts';
import { readingLine } from './useReading.ts';

test('the line that says which day is read goes to the bottom with the end of the page', () => {
  expect(readingLine(300, 900, 0, 5000)).toBe(300);
  expect(readingLine(300, 900, 4400, 5000)).toBe(300);
  expect(readingLine(300, 900, 4700, 5000)).toBe(600);
  expect(readingLine(300, 900, 5000, 5000)).toBe(900);
  expect(readingLine(300, 900, 0, 200), 'a page that hardly scrolls starts at its beginning').toBe(300);
  expect(readingLine(300, 900, 0, 0)).toBeNull();
});

test('the large photo of a day is its main one, else the first wide one, else the first', () => {
  const photo = (id: string, width = 1600, height = 1067) => ({ id, width, height });
  const upright = photo('u', 1067, 1600);
  const all = [upright, ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => photo(id))];
  expect(mosaicOf([], null)).toBeNull();
  expect(mosaicOf([upright], null)).toMatchObject({ large: { id: 'u' }, beside: [], more: 0 });
  const mosaic = mosaicOf(all, null)!;
  expect([mosaic.large.id, mosaic.beside.map((p) => p.id).join(''), mosaic.more]).toEqual(['a', 'ubcd', 2]);
  expect(mosaicOf(all, 'u')?.large.id).toBe('u');
  expect([mosaicOf(all, 'gone')?.large.id, mosaicOf(all, undefined)?.large.id]).toEqual(['a', 'a']);
});
