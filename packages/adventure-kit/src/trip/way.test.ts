import { expect, test } from 'vitest';
import { encoded } from '../map/polyline.ts';
import type { PhotoShown } from '../ui/pictures.tsx';
import type { ActivityShown, DayShown, TripShown } from './types.ts';
import { endsOnTop, heightAt, isOneDay, type Moment, momentsOf, placeAt, spotsOf, staysBelow, timesBelow, topOf, wayOf } from './way.ts';

const activity = (more: Partial<ActivityShown> = {}): ActivityShown => ({ sport: 'cycling', name: 'Ride', startedAt: '2026-06-13T04:00:00Z', endedAt: '2026-06-13T14:00:00Z', durationSeconds: 3600, distanceMeters: 10_000, route: [], heights: [100, 200, 100], ...more });
const day = (activities: ActivityShown[], photos: PhotoShown[] = []): DayShown => ({ number: 1, day: '2026-06-13', title: null, note: null, activities, sport: 'cycling', distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, weather: null, towns: [], summits: [], photos });
const photo = (id: string, more: Partial<PhotoShown> = {}): PhotoShown => ({ id, isVideo: false, caption: null, position: null, width: 1600, height: 1067, ...more });
const summit = (name: string, elevationMeters: number | null) => ({ name, elevationMeters, latitude: 45, longitude: 5 });
const PARIS = 'Europe/Paris';

test('a trip is one of a day when its first day is its last, and not while it goes on', () => {
  const trip = (from: string, to: string | null, days: number) => ({ from, to, days: Array(days).fill(day([])) }) as unknown as TripShown;
  expect(isOneDay(trip('2026-06-13', '2026-06-13', 1))).toBe(true);
  expect([trip('2026-06-13', null, 1), trip('2026-06-13', '2026-06-14', 1), trip('2026-06-13', '2026-06-14', 2)].map(isOneDay)).toEqual([false, false, false]);
});

test('the way is the activities one after the other, as wide as they were long, with a stretch whose heights are not known', () => {
  const way = wayOf(day([activity(), activity({ distanceMeters: 0, heights: [9000, 9000] }), activity({ distanceMeters: 30_000, heights: [] }), activity({ heights: [400, 800] })]))!;
  expect(way.parts.map((p) => [p.startsAt, p.meters])).toEqual([[0, 10_000], [10_000, 30_000], [40_000, 10_000]]);
  expect([way.meters, way.lowest, way.highest]).toEqual([50_000, 100, 800]);
  expect([0, 2_500, 5_000, 20_000, 45_000, 50_000, 60_000].map((meters) => heightAt(way, meters))).toEqual([100, 150, 200, null, 600, 800, 800]);
  expect([wayOf(day([])), wayOf(day([activity({ heights: [] })]))]).toEqual([null, null]);
});

test('a flat day looks flat', () => {
  expect(wayOf(day([activity({ heights: [90, 110] })]))).toMatchObject({ lowest: 90, highest: 290 });
});

test('the top has the name and the height of the highest summit, when that is where it was', () => {
  const way = wayOf(day([activity({ heights: [100, 1338, 300] })]))!;
  expect(topOf(way, [summit('Goose Saddle', null), summit('Owl Rock', 900), summit('Kettle Hill', 1345)])).toEqual({ meters: 5_000, height: 1345, name: 'Kettle Hill' });
  // a road that is higher than the summit keeps its own height
  for (const summits of [[], [summit('Owl Rock', 900)], [summit('Goose Saddle', null)]]) expect(topOf(way, summits)).toEqual({ meters: 5_000, height: 1338, name: null });
  const up = wayOf(day([activity({ heights: [100, 1338, 1300] }), activity({ heights: [1300, 1345] })]))!;
  expect([endsOnTop(way, topOf(way, [])), endsOnTop(up, topOf(up, []))]).toEqual([false, true]);
});

test('a place on the way is as far along the line on the map, also where the watch stood still', () => {
  const lines = [encoded([[5, 45], [5.1, 45]]), encoded([[5.1, 45], [5.1, 45], [5.4, 45]])];
  const way = wayOf(day([activity({ route: lines }), activity({ route: [] })]))!;
  const at = (meters: number) => placeAt(way, meters)?.map((degrees) => Number(degrees.toFixed(4)));
  expect([at(0), at(1_250), at(2_500), at(6_250)]).toEqual([[5, 45], [5.05, 45], [5.1, 45], [5.25, 45]]);
  expect(at(9_999.99)).toEqual([5.4, 45]);
  expect(at(12_000)).toBeUndefined();
});

test('whether the way runs through what stands above its start', () => {
  const way = wayOf(day([activity({ heights: [100, 120, 300, 100] }), activity({ heights: [] })]))!;
  expect([staysBelow(way, 130, 5_000), staysBelow(way, 110, 5_000), staysBelow(way, 130, 7_000), staysBelow(way, 301, 20_000)]).toEqual([true, false, false, true]);
});

/** `06:00 start`, `06:10 a b`, `16:00 end` */
const told = (moments: Moment[]) => moments.map((m) => `${m.at === null ? '' : `${m.at.slice(11, 16)} `}${m.what === 'photos' ? m.photos.map((p) => p.id).join(' ') : m.what}`);
const taken = (id: string, at: string) => photo(id, { takenAt: `2026-06-13T${at}:00Z` });

test('the day by the clock: photos of half an hour are one moment, which setting off and arriving end', () => {
  const photos = [taken('early', '03:50'), taken('a', '04:10'), taken('b', '04:40'), taken('c', '04:41'), taken('d', '13:55'), taken('top', '14:00'), taken('late', '14:20')];
  expect(told(momentsOf(day([activity()], photos), PARIS))).toEqual(['03:50 early', '04:00 start', '04:10 a b', '04:41 c', '13:55 d', '14:00 end', '14:00 top late']);
});

test('photos every ten minutes are not one moment of the whole day', () => {
  const photos = Array.from({ length: 24 }, (_, i) => taken(`p${i}`, `${String(5 + Math.floor(i / 6)).padStart(2, '0')}:${i % 6}0`));
  const moments = momentsOf(day([activity()], photos), PARIS);
  expect(moments.map((m) => (m.what === 'photos' ? m.photos.length : m.what))).toEqual(['start', 4, 4, 4, 4, 4, 4, 'end']);
});

test('several activities each set off, and only the last end is told, when it is known', () => {
  const [ride, walk] = [activity({ endedAt: '2026-06-13T09:00:00Z' }), activity({ startedAt: '2026-06-13T10:00:00Z', endedAt: '2026-06-13T12:00:00Z' })];
  expect(told(momentsOf(day([walk, ride]), PARIS))).toEqual(['04:00 start', '10:00 start', '12:00 end']);
  expect(told(momentsOf(day([ride, { ...walk, endedAt: null }]), PARIS))).toEqual(['04:00 start', '10:00 start']);
});

test('without times the photos are all together, and a photo without one is at the end', () => {
  const photos = [taken('a', '05:00'), photo('b')];
  expect(told(momentsOf(day([activity()], photos), undefined))).toEqual(['a b']);
  expect(told(momentsOf(day([activity({ startedAt: undefined }), activity()], photos), PARIS))).toEqual(['start', 'start', 'a b']);
  expect(told(momentsOf(day([activity()], photos), PARIS))).toEqual(['04:00 start', '05:00 a', '14:00 end', 'b']);
  expect(told(momentsOf(day([], photos.slice(0, 1)), PARIS))).toEqual(['05:00 a']);
  expect(momentsOf(day([activity()]), undefined)).toEqual([]);
});

test('each moment is where it was on the way: after the end at the end, and nowhere while it is not known', () => {
  const [ride, walk] = [activity({ endedAt: '2026-06-13T09:00:00Z' }), activity({ startedAt: '2026-06-13T10:00:00Z', endedAt: '2026-06-13T12:00:00Z' })];
  const photos = [taken('unknown', '05:00'), { ...taken('b', '07:00'), alongMeters: 4_000 }, taken('later', '13:00')];
  const both = day([ride, walk], photos);
  const way = wayOf(both)!;
  expect(spotsOf(momentsOf(both, PARIS), way).map(({ moment, meters }) => [moment, meters])).toEqual([[0, 0], [2, 4_000], [3, 10_000], [4, 20_000], [5, 20_000]]);
  expect(spotsOf(momentsOf(both, undefined), way)).toEqual([]);
});

test('the times below the way: the first and the last before the others, as far as there is room, none beyond the edges', () => {
  const way = wayOf(day([activity()]))!;
  const below = (width: number, ...meters: number[]) => timesBelow(meters.map((m, moment) => ({ moment, at: '', meters: m })), way, width).map(({ moment, left }) => [moment, left]);
  expect(below(1000, 0, 200, 5_000, 9_800, 10_000, 10_000)).toEqual([[0, 0], [2, 478], [4, 956]]);
  expect(below(1000, 5_000, 5_200, 6_000)).toEqual([[0, 478], [2, 578]]);
  expect(below(0)).toEqual([]);
});
