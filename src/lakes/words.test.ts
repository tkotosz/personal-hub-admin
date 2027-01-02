import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Lake, Lap } from './api.ts';
import { lakePath, LIST_SHOWN, listInWords, timesText, withPhotos } from './words.ts';

test('a card says how often a lake was ridden around, and the fastest', () => {
  expect(timesText({ count: 9, fastestSeconds: 17_000 })).toBe('9 times around, the fastest in 4h 43m');
  expect(timesText({ count: 1, fastestSeconds: 5_400 })).toBe('Once around, in 1h 30m');
  // only in several days, or as a part of a longer ride
  expect(timesText({ count: 2, fastestSeconds: null })).toBe('2 times around');
  expect(timesText({ count: 1, fastestSeconds: null })).toBe('Once around');
  expect(timesText({ count: 0, fastestSeconds: null })).toBe('Still to ride');
  expect(lakePath('a/b')).toBe('/lakes/a%2Fb');
});

test('chosen photos come to their lap, and the rest of the lake stays', () => {
  const lap = (id: string, photoCount: number) => ({ id, name: id, photos: [], photoCount }) as unknown as Lap;
  const lake = { name: 'Mirror Lake', laps: [lap('first', 3), lap('second', 4)] } as unknown as Lake;
  const photo = { id: 'one' } as unknown as Lap['photos'][number];
  const changed = withPhotos(lake, { laps: [{ id: 'second', photos: [photo], photoCount: 5 }] });
  expect(changed.laps).toEqual([lap('first', 3), { ...lap('second', 5), photos: [photo] }]);
  expect(changed.name).toBe('Mirror Lake');
});

test('every error of the list has a sentence', () => {
  const schema = readFileSync(new URL('../../schema/admin.graphql', import.meta.url), 'utf8');
  const codes = /whether it is on the owner's site\. Codes: (.+)\.\s+"""\s+saveLakeList\(/.exec(schema)![1].split(', ');
  expect(codes).toContain('NO_SITE');
  for (const code of codes) expect(listInWords({ path: null, code, message: 'as it came' }).message, code).toMatch(/^[A-Z].{10,}\.$/);
  expect(listInWords({ path: null, code: 'NEWER', message: 'as it came' }).message).toBe('as it came');
});

test('it is said before what visitors see of the list, and that whole ways show where a door is', () => {
  const all = LIST_SHOWN.join(' ');
  for (const said of ['home page', 'over for 24 hours', 'A lap that starts at your door shows where that is', 'Never the notes and links']) expect(all).toContain(said);
});
