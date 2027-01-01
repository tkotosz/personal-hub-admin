import { expect, test } from 'vitest';
import type { Trip, TripDay, TripPhoto } from './api.ts';
import { photosShown, photosText, withCaption, withDays } from './words.ts';

const photo = (id: string) => ({ id, caption: null }) as TripPhoto;
const day = (more: Partial<TripDay> = {}) => ({ number: 1, day: '2026-05-01', title: null, photos: [], photoCount: 0, ...more }) as TripDay;

test('how many photos of a day are shown', () => {
  expect(photosText(day({ photos: [photo('p')], photoCount: 250 }))).toBe('1 of 250 photos shown');
  expect(photosText(day())).toBe('No photos of this day');
});

test('a change comes into the trip where it belongs', () => {
  const before = { days: [day({ photos: [photo('p'), photo('q')] }), day({ number: 2, day: '2026-05-02' })], cover: photo('p') } as Trip;
  const captioned = withCaption(before, 'p', ' At the lake ');
  expect([captioned.cover?.caption, captioned.days[0].photos.map((p) => p.caption)]).toEqual(['At the lake', ['At the lake', null]]);
  expect(withCaption(captioned, 'p', ' ').cover?.caption).toBeNull();
  const written = withDays(before, [{ day: '2026-05-02', title: 'Rest', ownTitle: 'Rest', note: null }]);
  expect(written.days.map((d) => d.title)).toEqual([null, 'Rest']);
  const chosen = withDays(before, [{ day: '2026-05-01', mainPhotoId: 'q' }]);
  expect([chosen.days.map((d) => d.mainPhotoId), chosen.days[0].photos.length, chosen.cover?.id]).toEqual([['q', undefined], 2, 'p']);
});

test('the photos the page shows are those of its days as they are now', () => {
  const trip = { days: [day({ photos: [photo('p'), photo('q')], photoCount: 90 }), day({ number: 2, day: '2026-05-02', photoCount: 12 }), day({ number: 3, day: '2026-05-03', photos: [photo('r')] })], cover: photo('p') } as Trip;
  expect(photosShown(trip)).toEqual(['p', 'q', 'r']);
  expect(photosShown(withCaption(withDays(trip, [{ day: '2026-05-01', title: 'Rest', ownTitle: 'Rest', note: null }]), 'p', 'At the lake'))).toEqual(['p', 'q', 'r']);
});
