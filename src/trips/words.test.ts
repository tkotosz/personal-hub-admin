import { expect, test } from 'vitest';
import type { Trip, TripDay, TripPhoto } from './api.ts';
import { photosText, withCaption, withDayWords } from './words.ts';

const photo = (id: string) => ({ id, caption: null }) as TripPhoto;
const day = (more: Partial<TripDay> = {}) => ({ number: 1, title: null, photos: [], photoCount: 0, ...more }) as TripDay;

test('how many photos of a day are shown', () => {
  expect(photosText(day({ photos: [photo('p')], photoCount: 250 }))).toBe('1 of 250 photos shown');
  expect(photosText(day())).toBe('No photos of this day');
});

test('a change comes into the trip where it belongs', () => {
  const before = { days: [day({ photos: [photo('p'), photo('q')] }), day({ number: 2 })], cover: photo('p') } as Trip;
  const captioned = withCaption(before, 'p', ' At the lake ');
  expect([captioned.cover?.caption, captioned.days[0].photos.map((p) => p.caption)]).toEqual(['At the lake', ['At the lake', null]]);
  expect(withCaption(captioned, 'p', ' ').cover?.caption).toBeNull();
  const written = withDayWords(before, [{ number: 2, title: 'Rest', ownTitle: 'Rest', note: null }]);
  expect(written.days.map((d) => d.title)).toEqual([null, 'Rest']);
});
