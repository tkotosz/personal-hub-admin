import { encoded } from '@tkotosz/adventure-kit/map';
import { expect, test } from 'vitest';
import type { Trip, TripDay, TripPhoto } from './api.ts';
import { daysOnMap, placesOf } from './onMap.ts';
import { aboutDay, daysText, firstSummits, firstTowns, mosaicOf, photosText, profileOf, rangeOf, readingLine, spanOf, totalsOf, withCaption, withDayWords } from './words.ts';

const activity = (more: Partial<TripDay['activities'][number]> = {}) => ({ id: 'a', sport: 'cycling', name: 'Ride', startedAt: '2026-05-01T06:30:00Z', durationSeconds: 3600, distanceMeters: 20_000, route: [], heights: [], ...more });
const day = (more: Partial<TripDay> = {}): TripDay => ({
  number: 1, day: '2026-05-01', startsAt: '2026-04-30T22:00:00Z', endsAt: '2026-05-01T22:00:00Z', title: null, ownTitle: null, note: null, activities: [], leftOut: [], sport: null,
  distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, weather: null, towns: [], summits: [], photos: [], photoCount: 0, ...more,
});
const photo = (id: string, more: Partial<TripPhoto> = {}): TripPhoto => ({ id, takenAt: '2026-05-01T08:00:00Z', isVideo: false, caption: null, position: null, width: 1600, height: 1067, thumbnail: null, large: null, ...more });
const trip = (days: TripDay[], more: Partial<Trip> = {}): Trip => ({ id: 't', name: 'T', from: '2026-05-01', to: '2026-05-02', timeZone: 'Europe/Paris', text: null, cover: null, days, distanceMeters: 0, elevationGainMeters: 0, newTownCount: 0, newSummitCount: 0, share: null, ...more });

test('the days of a trip in words', () => {
  expect(spanOf('2026-05-01', '2026-05-09')).toBe('1 to 9 May 2026');
  expect(spanOf('2026-04-28', '2026-05-03')).toBe('28 April to 3 May 2026');
  expect(spanOf('2026-12-30', '2027-01-02')).toBe('30 December 2026 to 2 January 2027');
  expect(spanOf('2026-05-01', '2026-05-01')).toBe('1 May 2026');
  expect(daysText('2026-04-28', '2026-05-03')).toBe('6 days');
  expect(daysText('2026-05-01', '2026-05-01')).toBe('1 day');
});

test('a day says when it was, in the time of the trip, to the end of the activity that ended last', () => {
  const evening = activity({ startedAt: '2026-05-01T18:00:00Z', durationSeconds: 600 });
  const long = activity({ durationSeconds: 13 * 3600 });
  const weather = { temperatureCelsius: 12, lowestCelsius: 11, highestCelsius: 13, sky: 'CLEAR' as const, daylight: true, wind: { metersPerSecond: 1, gustsMetersPerSecond: 2, directionDegrees: 0 } };
  expect(aboutDay(day({ activities: [long, evening], weather }), 'Europe/Paris')).toBe('Fri 1 May · 08:30 to 21:30 · ☀️ 12°');
  expect(aboutDay(day(), 'Europe/Paris')).toBe('Fri 1 May');
});

test('the numbers leave out what there is none of', () => {
  expect(totalsOf(trip([day()], { distanceMeters: 1_000, newTownCount: 1 })).map((f) => `${f.number} ${f.text}`)).toEqual(['1 day', '1.0 km distance', '1 new town']);
});

test('what was new on a day: summits and passes, and the first towns by name', () => {
  const summit = { name: 'Kettle Hill', isPass: false, elevationMeters: 1345, latitude: 0, longitude: 0, isFirst: true };
  expect(firstSummits(day({ summits: [summit, { ...summit, name: 'Fog Pass', isPass: true, elevationMeters: null }, { ...summit, isFirst: false }] }))).toEqual(['First time on Kettle Hill, 1 345 m', 'First time over Fog Pass']);
  const towns = (n: number) => day({ towns: [{ name: 'Known', isFirst: false }, ...Array.from({ length: n }, (_, i) => ({ name: `T${i}`, isFirst: true }))] });
  expect(firstTowns(towns(0))).toBeNull();
  expect(firstTowns(towns(1))).toEqual({ text: 'New town: T0', more: [] });
  expect(firstTowns(towns(10))?.more).toEqual([]);
  expect(firstTowns(towns(11))).toEqual({ text: '11 new towns: T0, T1, T2, T3, T4, T5, T6, T7', more: ['T8', 'T9', 'T10'] });
  expect(photosText(day({ photos: [photo('p')], photoCount: 250 }))).toBe('1 of 250 photos shown');
});

test('the heights of a day: its activities side by side, as wide as they were long', () => {
  const [low, high] = [activity({ heights: [100, 100], distanceMeters: 30_000 }), activity({ heights: [500, 500], distanceMeters: 10_000 })];
  const both = day({ activities: [low, activity({ heights: [] }), high] });
  expect(rangeOf([both])).toEqual({ lowest: 100, highest: 500 });
  expect(profileOf(both, rangeOf([both]))).toBe('M0 100L0.0 88.0L75.0 88.0L75.0 4.0L100.0 4.0L100 100Z');
  expect(profileOf(day({ activities: [activity()] }), rangeOf([]))).toBeNull();
  expect(rangeOf([day({ activities: [low] })])).toEqual({ lowest: 100, highest: 300 });
});

test('the line that says which day is read goes to the bottom with the end of the page', () => {
  expect(readingLine(300, 900, 0, 5000)).toBe(300);
  expect(readingLine(300, 900, 4400, 5000)).toBe(300);
  expect(readingLine(300, 900, 4700, 5000)).toBe(600);
  expect(readingLine(300, 900, 5000, 5000)).toBe(900);
  expect(readingLine(300, 900, 0, 200), 'a page that hardly scrolls starts at its beginning').toBe(300);
  expect(readingLine(300, 900, 0, 0)).toBeNull();
});

test('a change comes into the trip where it belongs', () => {
  const before = trip([day({ photos: [photo('p'), photo('q')] }), day({ number: 2 })], { cover: photo('p') });
  const captioned = withCaption(before, 'p', ' At the lake ');
  expect([captioned.cover?.caption, captioned.days[0].photos.map((p) => p.caption)]).toEqual(['At the lake', ['At the lake', null]]);
  expect(withCaption(captioned, 'p', ' ').cover?.caption).toBeNull();
  const written = withDayWords(before, [{ number: 2, title: 'Rest', ownTitle: 'Rest', note: null }]);
  expect(written.days.map((d) => d.title)).toEqual([null, 'Rest']);
});

test('the large photo of a day is the cover, else a wide one', () => {
  const upright = photo('u', { width: 1067, height: 1600 });
  const all = [upright, ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => photo(id))];
  expect(mosaicOf([], null)).toBeNull();
  expect(mosaicOf([upright], null)).toMatchObject({ large: { id: 'u' }, beside: [], more: 0 });
  const mosaic = mosaicOf(all, null)!;
  expect([mosaic.large.id, mosaic.beside.map((p) => p.id).join(''), mosaic.more]).toEqual(['a', 'ubcd', 2]);
  expect(mosaicOf(all, 'u')?.large.id).toBe('u');
});

test('on the map a day without a route is where its photos are, else where the one before ended, else where the next one starts', () => {
  const route = [encoded([[5, 45], [6, 46]])];
  const ride = day({ activities: [activity({ route })] });
  const located = day({ photos: [photo('p'), photo('q', { position: { latitude: 47, longitude: 7 } })] });
  const days = daysOnMap(trip([day(), ride, day(), located]));
  expect(days.map((d) => d.at)).toEqual([[5, 45], [5, 45], [6, 46], [7, 47]]);
  expect(days.map((d) => d.isRest)).toEqual([true, false, true, true]);
  expect(placesOf(days[2])).toEqual([[6, 46]]);
  expect(placesOf(days[3])).toEqual([[7, 47]]);
  expect(daysOnMap(trip([day()]))[0].at).toBeNull();
});
