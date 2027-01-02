import { expect, test } from 'vitest';
import { encoded } from '../map/polyline.ts';
import type { PhotoShown, Pictures } from '../ui/pictures.tsx';
import { daysOnMap, placesOf } from './onMap.ts';
import type { ActivityShown, DayShown, TripShown } from './types.ts';
import { aboutDay, farOn, firstFew, numbersOf, numbersOfOneDay, profileOf, rangeOf, slidesOf, summitsOf, totalsOf } from './words.ts';

const activity = (more: Partial<ActivityShown> = {}): ActivityShown => ({ sport: 'cycling', name: 'Ride', startedAt: '2026-05-01T06:30:00Z', durationSeconds: 3600, distanceMeters: 20_000, route: [], heights: [], ...more });
const day = (more: Partial<DayShown> = {}): DayShown => ({
  number: 1, day: '2026-05-01', title: null, note: null, activities: [], sport: null, distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, weather: null, towns: [], summits: [], photos: [], ...more,
});
const photo = (id: string, more: Partial<PhotoShown> = {}): PhotoShown => ({ id, takenAt: '2026-05-01T08:00:00Z', isVideo: false, caption: null, position: null, width: 1600, height: 1067, ...more });
const trip = (days: DayShown[], more: Partial<TripShown> = {}): TripShown => ({ name: 'T', from: '2026-05-01', to: '2026-05-02', timeZone: 'Europe/Paris', text: null, cover: null, days, distanceMeters: 0, elevationGainMeters: 0, ...more });
const PICTURES: Pictures<PhotoShown> = { small: ({ id }) => (id === 'none' ? undefined : `/${id}.webp`), large: () => null };

test('a day says when it was, in the time of the trip, to the end of the activity that ended last', () => {
  const evening = activity({ startedAt: '2026-05-01T18:00:00Z', durationSeconds: 600 });
  const long = activity({ durationSeconds: 13 * 3600 });
  const weather = { temperatureCelsius: 12, lowestCelsius: 11, highestCelsius: 13, sky: 'CLEAR' as const, daylight: true, wind: { metersPerSecond: 3.6, gustsMetersPerSecond: 8.4, directionDegrees: 325 } };
  expect(aboutDay(day({ activities: [long, evening], weather }), 'Europe/Paris')).toBe('Fri 1 May · 08:30 to 21:30 · ☀️ 12° · 💨 13 km/h NW');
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

test('a photo says of which day it can be the main one, and whether it is', () => {
  const days = [day({ photos: [photo('p'), photo('q')], mainPhotoId: 'q' }), day({ number: 2, photos: [photo('r')] })];
  expect(slidesOf(trip(days), ['p', 'q', 'r']).map((s) => [s.among, s.isMain])).toEqual([['day 1', false], ['day 1', true], ['day 2', false]]);
});

test('a trip of one day has no number for its day', () => {
  const one = trip([day({ photos: [photo('p')], mainPhotoId: 'p' })], { to: '2026-05-01' });
  expect(slidesOf(one, ['p'])).toMatchObject([{ about: 'Fri 1 May at 10:00', among: 'the day', isMain: true }]);
  // it went on past midnight
  expect(slidesOf(trip([day({ photos: [photo('late', { takenAt: '2026-05-01T22:24:00Z' })] })], { to: '2026-05-01' }), ['late'])[0].about).toBe('Sat 2 May at 00:24');
  const numbers = (...activities: ActivityShown[]) => numbersOfOneDay(trip([day({ activities, distanceMeters: 187_000, durationSeconds: 33_600, elevationGainMeters: 1480, elevationLossMeters: 230, towns: [{ name: 'Mill' }] })]));
  const ride = numbers(activity(), activity({ sport: 'mountain_biking' }));
  expect([ride.far, ride.long, ...ride.facts.map((f) => `${f.number} ${f.text}`)]).toEqual(['187 km', '9h 20m riding', '1 480 m up and down', '1 town']);
  expect(numbers(activity(), activity({ sport: 'hiking' })).long).toBe('9h 20m moving');
  expect(numbersOfOneDay(trip([day()]))).toEqual({ far: null, long: null, facts: [] });
});

test('how far along is written as the length of the way is', () => {
  expect([farOn(12_300, 12_300), farOn(12_300, 600), farOn(187_000, 187_000), farOn(187_000, 38_200)]).toEqual(['12.3 km', '0.6 km', '187 km', '38 km']);
});

const summit = (name: string, elevationMeters: number | null, latitude = 45) => ({ name, elevationMeters, latitude, longitude: 5 });

test('the numbers leave out what there is none of', () => {
  expect(totalsOf(trip([day({ towns: [{ name: 'Mill' }] })], { distanceMeters: 1_000 })).map((f) => `${f.number} ${f.text}`)).toEqual(['1 day', '1.0 km distance', '1 town']);
});

test('how far down it went stands beside the climb, alone where nothing was climbed, and nowhere while it is not known', () => {
  const facts = (elevationGainMeters: number, elevationLossMeters?: number | null) => {
    const [ofTrip, ofDay] = [totalsOf(trip([day()], { elevationGainMeters, elevationLossMeters })).slice(1), numbersOf(day({ activities: [activity()], elevationGainMeters, elevationLossMeters })).slice(1)];
    expect(ofTrip).toEqual(ofDay);
    return ofTrip;
  };
  expect(facts(1250, 1480.4)).toEqual([{ number: '1 250 m', text: 'up and down', down: '1 480 m' }]);
  expect([facts(1250), facts(1250, null), facts(1250, 0.4)]).toEqual(Array(3).fill([{ number: '1 250 m', text: 'climb' }]));
  expect(facts(0, 700)).toEqual([{ number: '700 m', text: 'down' }]);
  expect(facts(0, null)).toEqual([]);
});

test('a town or a summit of two days is counted once, two summits of one name are two', () => {
  const days = [
    day({ towns: [{ name: 'Mill' }, { name: 'Harbor' }], summits: [summit('Kettle Hill', 1345)] }),
    day({ towns: [{ name: 'Harbor' }, { name: 'Quince' }], summits: [summit('Kettle Hill', 1345), summit('Kettle Hill', 400, 46)] }),
  ];
  expect(totalsOf(trip(days)).map((f) => `${f.number} ${f.text}`)).toEqual(['2 days', '3 towns', '2 summits']);
});

test('a summit says how high it is, when that is known', () => {
  expect(summitsOf(day({ summits: [summit('Kettle Hill', 1345), summit('Fog Pass', null)] }))).toEqual(['Kettle Hill 1 345 m', 'Fog Pass']);
});

test('a long list names the first few, and one or two more instead of counting them', () => {
  const names = (n: number) => Array.from({ length: n }, (_, i) => `T${i}`);
  expect(firstFew(names(14))).toEqual({ shown: names(14), more: [] });
  expect(firstFew(names(15))).toEqual({ shown: names(12), more: ['T12', 'T13', 'T14'] });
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

test('on the map, too, the small pictures an app has to load are only asked for when they are needed', async () => {
  const asked: string[] = [];
  const loadSmall = async (address: string) => {
    asked.push(address);
    return `blob:${address}`;
  };
  const at = { position: { latitude: 47, longitude: 7 } };
  const [p, none] = daysOnMap(trip([day({ photos: [photo('p', at), photo('none', at)] })]), { ...PICTURES, loadSmall })[0].photos;
  expect([asked, none.picture]).toEqual([[], undefined]);
  expect(await (p.picture as () => Promise<string>)()).toBe('blob:/p.webp');
});
