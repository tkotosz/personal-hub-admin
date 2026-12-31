import { expect, test } from 'vitest';
import { encoded } from '../map/polyline.ts';
import type { PhotoShown, Pictures } from '../ui/pictures.tsx';
import { daysOnMap, placesOf } from './onMap.ts';
import type { ActivityShown, DayShown, TripShown } from './types.ts';
import { aboutDay, firstSummits, firstTowns, profileOf, rangeOf, slidesOf, totalsOf } from './words.ts';

const activity = (more: Partial<ActivityShown> = {}): ActivityShown => ({ sport: 'cycling', name: 'Ride', startedAt: '2026-05-01T06:30:00Z', durationSeconds: 3600, distanceMeters: 20_000, route: [], heights: [], ...more });
const day = (more: Partial<DayShown> = {}): DayShown => ({
  number: 1, day: '2026-05-01', title: null, note: null, activities: [], sport: null, distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, weather: null, towns: [], summits: [], photos: [], ...more,
});
const photo = (id: string, more: Partial<PhotoShown> = {}): PhotoShown => ({ id, takenAt: '2026-05-01T08:00:00Z', isVideo: false, caption: null, position: null, width: 1600, height: 1067, ...more });
const trip = (days: DayShown[], more: Partial<TripShown> = {}): TripShown => ({ name: 'T', from: '2026-05-01', to: '2026-05-02', timeZone: 'Europe/Paris', text: null, cover: null, days, distanceMeters: 0, elevationGainMeters: 0, newTownCount: 0, newSummitCount: 0, ...more });
const PICTURES: Pictures<PhotoShown> = { small: ({ id }) => (id === 'none' ? undefined : `/${id}.webp`), large: () => null };

test('a day says when it was, in the time of the trip, to the end of the activity that ended last', () => {
  const evening = activity({ startedAt: '2026-05-01T18:00:00Z', durationSeconds: 600 });
  const long = activity({ durationSeconds: 13 * 3600 });
  const weather = { temperatureCelsius: 12, lowestCelsius: 11, highestCelsius: 13, sky: 'CLEAR' as const, daylight: true };
  expect(aboutDay(day({ activities: [long, evening], weather }), 'Europe/Paris')).toBe('Fri 1 May · 08:30 to 21:30 · ☀️ 12°');
  expect(aboutDay(day(), 'Europe/Paris')).toBe('Fri 1 May');
});

test('without a time zone, or the moments, only days are told', () => {
  expect(aboutDay(day({ activities: [activity()] }), undefined)).toBe('Fri 1 May');
  expect(aboutDay(day({ activities: [activity({ startedAt: undefined })] }), 'Europe/Paris')).toBe('Fri 1 May');
  const about = (one: PhotoShown, more: Partial<TripShown> = {}) => slidesOf(trip([day({ photos: [one] })], more), ['p']).map((s) => s.about);
  expect(about(photo('p'))).toEqual(['Day 1, Fri 1 May at 10:00']);
  expect(about(photo('p', { takenAt: undefined }))).toEqual(['Day 1, Fri 1 May']);
  expect(about(photo('p'), { timeZone: undefined })).toEqual(['Day 1, Fri 1 May']);
  expect(about(photo('q'))).toEqual([]);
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
});

test('the heights of a day: its activities side by side, as wide as they were long', () => {
  const [low, high] = [activity({ heights: [100, 100], distanceMeters: 30_000 }), activity({ heights: [500, 500], distanceMeters: 10_000 })];
  const both = day({ activities: [low, activity({ heights: [] }), high] });
  expect(rangeOf([both])).toEqual({ lowest: 100, highest: 500 });
  expect(profileOf(both, rangeOf([both]))).toBe('M0 100L0.0 88.0L75.0 88.0L75.0 4.0L100.0 4.0L100 100Z');
  expect(profileOf(day({ activities: [activity()] }), rangeOf([]))).toBeNull();
  expect(rangeOf([day({ activities: [low] })])).toEqual({ lowest: 100, highest: 300 });
});

test('on the map a day without a route is where its photos are, else where the one before ended, else where the next one starts', () => {
  const route = [encoded([[5, 45], [6, 46]])];
  const ride = day({ activities: [activity({ route })] });
  const located = day({ photos: [photo('p'), photo('q', { position: { latitude: 47, longitude: 7 } })] });
  const days = daysOnMap(trip([day(), ride, day(), located]), PICTURES);
  expect(days.map((d) => d.at)).toEqual([[5, 45], [5, 45], [6, 46], [7, 47]]);
  expect(days.map((d) => d.isRest)).toEqual([true, false, true, true]);
  expect(placesOf(days[2])).toEqual([[6, 46]]);
  expect(placesOf(days[3])).toEqual([[7, 47]]);
  expect(daysOnMap(trip([day()]), PICTURES)[0].at).toBeNull();
});

test('the photos on the map have the pictures the app gives', () => {
  const at = { position: { latitude: 47, longitude: 7 } };
  expect(daysOnMap(trip([day({ photos: [photo('p', at), photo('none', at), photo('nowhere')] })]), PICTURES)[0].photos).toEqual([
    { id: 'p', picture: '/p.webp', at: [7, 47] },
    { id: 'none', picture: undefined, at: [7, 47] },
  ]);
});
