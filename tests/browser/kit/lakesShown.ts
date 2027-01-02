import type { LakeShown, LakesShown, LapShown, LapSumsShown } from '@tkotosz/adventure-kit/lakes';
import { encoded } from '../../../mock/polyline.ts';
import { water, type Point } from '../../../mock/water.ts';

/** Invented lakes as a visitor gets them: Mirror Lake with laps of every kind, and a few more for the list. */
const lines = (...all: Point[][]): string[] => all.map((line) => encoded(line.map(([latitude, longitude]) => ({ latitude, longitude }))));
const mirror = water({ at: [45.62, 5.42], loopKilometers: 96, stretch: 3.1, turn: 24, bays: 1 });

const lap = (name: string, from: string, kilometers: number, hours: number, more: Partial<LapShown> = {}): LapShown => ({
  name, from, to: from, dayCount: 1, distanceMeters: kilometers * 1000, durationSeconds: Math.round(hours * 3600), elevationGainMeters: Math.round(kilometers * 4.8), rideMeters: null,
  isFastest: false, notFastestBecause: null, route: lines(mirror.way(0, 1, kilometers)), photos: [], ...more,
});
const photo = (id: string, isUpright = false) => ({ id, isVideo: false, caption: null, position: null, width: isUpright ? 1067 : 1600, height: isUpright ? 1600 : 1067 });
const laps = [
  lap('The first time around', '2021-06-14', 99.4, 9.4, { to: '2021-06-18', dayCount: 5, route: lines(mirror.way(0, 0.3, 20), mirror.way(0.3, 0.55, 21), mirror.way(0.55, 1, 22)), photos: [photo('a1'), photo('a2', true), photo('a3')] }),
  lap('Around it in a day', '2022-05-21', 98.3, 6.4, { photos: [photo('b1')] }),
  lap('Lap with a headwind', '2023-06-10', 97.1, 5.9),
  lap('Before the storm', '2023-09-02', 96.8, 5.35),
  lap('The quick one', '2024-04-27', 92.6, 4.45, { notFastestBecause: 'I forgot to resume after the pier: about 4 km are not recorded.' }),
  lap('Around Mirror Lake', '2025-06-07', 96.9, 4.72, { isFastest: true, photos: [photo('c1'), photo('c2'), photo('c3', true), photo('c4'), photo('c5'), photo('c6')] }),
  lap('To Northtown the long way', '2025-09-13', 95.2, 5.6, { rideMeters: 182_400 }),
];
const none: LapSumsShown = { count: 0, distanceMeters: 0, durationSeconds: 0, fastestSeconds: null, elevationGainMeters: null, firstFrom: null, firstTo: null, lastTo: null, rideMeters: null };
const sums: LapSumsShown = {
  count: laps.length, distanceMeters: laps.reduce((sum, one) => sum + one.distanceMeters, 0), durationSeconds: laps.reduce((sum, one) => sum + one.durationSeconds, 0), fastestSeconds: 4.72 * 3600, elevationGainMeters: 465,
  firstFrom: laps[0].from, firstTo: laps[0].to, lastTo: laps.at(-1)!.to, rideMeters: null,
};

export const lake: LakeShown = { text: 'The first time took five days. Now it fits between two meals.', loopMeters: 96_000, outline: lines(...mirror.outline), way: laps[5].route, sums, laps };

const listed = (name: string, shape: Parameters<typeof water>[0], more: Partial<LapSumsShown> = {}) => {
  const { outline, way } = water(shape);
  return { name, loopMeters: shape.loopKilometers * 1000, outline: lines(...outline), way: lines(way(0, 1)), sums: { ...none, ...more } };
};
const once = (day: string, kilometers: number, hours: number): Partial<LapSumsShown> => ({ count: 1, distanceMeters: kilometers * 1000, durationSeconds: hours * 3600, fastestSeconds: hours * 3600, elevationGainMeters: kilometers * 8, firstFrom: day, firstTo: day, lastTo: day });
export const list: LakesShown = {
  title: 'Eight lakes worth riding around', text: 'All of them less than a day from Northtown.',
  lakes: [
    { name: 'Mirror Lake', ...lake },
    listed('Lantern Lake', { at: [45.02, 5.95], loopKilometers: 74, stretch: 2, turn: -38, bays: 2.2 }, once('2025-08-23', 75.6, 4.3)),
    listed('Umbrella Water', { at: [45.55, 6.35], loopKilometers: 52, stretch: 2.6, turn: 70, bays: 4.1, isCut: true }),
    listed('Kettle Pond', { at: [45.3, 5.05], loopKilometers: 31, stretch: 1.7, turn: 10, bays: 3.3 }, { ...once('2024-05-19', 31.8, 1.75), count: 2, lastTo: '2026-04-12' }),
    listed('Three Geese Reservoir', { at: [45.18, 6.62], loopKilometers: 24, stretch: 2.2, turn: -15, bays: 5.2 }),
    listed('Fog Mere', { at: [44.86, 5.3], loopKilometers: 14, stretch: 1.5, turn: 50, bays: 0.4 }, { ...once('2025-11-02', 14.3, 0.8), fastestSeconds: null, rideMeters: 128_200 }),
    { ...listed('Marmalade Lake', { at: [44.78, 6.12], loopKilometers: 9, stretch: 1.3, turn: 0, bays: 2.9 }), way: [] },
    listed('Quince Pond', { at: [45.36, 5.72], loopKilometers: 6, stretch: 1.6, turn: -60, bays: 1.8 }),
  ],
};
