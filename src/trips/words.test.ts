import { expect, test } from 'vitest';
import type { DoneOuting } from '../trails/api.ts';
import type { Trip, TripDay, TripPhoto } from './api.ts';
import { dayHasItsOwn, dayName, hasItsOwn, isOnTrail, photosShown, photosText, withCaption, withDays } from './words.ts';

const photo = (id: string) => ({ id, caption: null }) as TripPhoto;
const day = (more: Partial<TripDay> = {}) => ({ number: 1, day: '2026-05-01', title: null, photos: [], photoCount: 0, ...more }) as TripDay;

test('how many photos of a day are shown', () => {
  expect(photosText(day({ photos: [photo('p')], photoCount: 250 }))).toBe('1 of 250 photos shown');
  expect(photosText(day())).toBe('No photos of this day');
});

test('the day of a trip of one day is called without a number', () => {
  const [one, two] = [day(), day({ number: 2 })];
  expect([dayName({ days: [one] }, one), dayName({ days: [one, two] }, two)]).toEqual(['the day', 'day 2']);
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

test('once an outing is part of a trail, the trip has something of its own when that is not on the page of the trail', () => {
  const ride = (id: string) => ({ id }) as TripDay['activities'][number];
  const plain = (...ids: string[]) => day({ note: null, ownTitle: null, arePhotosChosen: false, activities: ids.map(ride) });
  const outings = [{ activity: { id: 'hike' } }] as DoneOuting[];
  const trip = (more: Partial<Trip>) => ({ share: null, site: null, days: [plain(), plain('hike')], ...more }) as Trip;
  expect([isOnTrail(plain('hike', 'home'), outings), isOnTrail(plain('home'), outings), isOnTrail(plain(), outings)]).toEqual([true, false, false]);
  expect([plain(), plain('hike'), plain('hike', 'home'), { ...plain(), note: 'By train.' }, { ...plain('hike'), arePhotosChosen: true }, { ...plain('hike'), ownTitle: 'Up' }, { ...plain(), photoCount: 15 }, { ...plain('hike'), photoCount: 15 }].map((one) => dayHasItsOwn(one, outings))).toEqual([false, false, true, true, true, true, true, false]);
  expect(hasItsOwn(trip({}), outings)).toBe(false);
  expect([{ days: [plain('home')] }, { share: { url: 'https://share.example.com/trip/1', withPhotos: true, withNotes: true } }, { site: { url: 'https://site.example.com/adventures/1' } as Trip['site'] }].map((more) => hasItsOwn(trip(more), outings))).toEqual([true, true, true]);
});
