import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { encoded } from '../map/polyline.ts';
import type { Pictures, PhotoShown } from '../ui/index.ts';
import { drawnLake, LakeDrawing, LakesView, LakeView, type LakeListed, type LakeShown, type LakeTools, type LapShown, type LapSumsShown } from './index.ts';
import { doneText, lakeText, lapText } from './words.ts';

const square = (west: number, south: number, wide: number, high: number) => encoded([[west, south], [west + wide, south], [west + wide, south + high], [west, south + high], [west, south]]);
const none: LapSumsShown = { count: 0, distanceMeters: 0, durationSeconds: 0, fastestSeconds: null, elevationGainMeters: null, firstFrom: null, firstTo: null, lastTo: null, rideMeters: null };
const once: LapSumsShown = { ...none, count: 1, distanceMeters: 96_000, durationSeconds: 18_000, fastestSeconds: 18_000, elevationGainMeters: 450, firstFrom: '2025-06-07', firstTo: '2025-06-07', lastTo: '2025-06-07' };
const mirror: LakeListed = { name: 'Mirror Lake', loopMeters: 96_000, outline: [square(5, 45, 0.3, 0.1)], way: [square(4.99, 44.99, 0.32, 0.12)], sums: once };
const quince: LakeListed = { name: 'Quince Pond', loopMeters: 6_000, outline: [square(5, 45, 0.02, 0.01)], way: [], sums: none };
const photo: PhotoShown = { id: 'p1', isVideo: false, caption: null, position: null, width: 1600, height: 1067 };
const lap: LapShown = { name: 'The first time around', from: '2021-06-14', to: '2021-06-18', dayCount: 5, distanceMeters: 99_400, durationSeconds: 33_840, elevationGainMeters: 485, rideMeters: null, isFastest: false, notFastestBecause: null, route: mirror.way, photos: [photo] };
const lake: LakeShown = { ...mirror, text: 'Between two meals.', laps: [lap, { ...lap, name: 'The quick one', photos: [], notFastestBecause: 'The pier is missing.' }] };
const pictures: Pictures<PhotoShown> = { small: ({ id }) => `/pictures/${id}-small.webp`, large: () => null };
const shown = (page: ReactNode) => renderToStaticMarkup(page);

it('draws in kilometers, wherever on earth a lake is', () => {
  const { width, height } = drawnLake({ outline: [square(5, 45, 0.1, 0.1)], way: [] });
  expect(height).toBeCloseTo(11.12, 2);
  expect(width).toBeCloseTo(11.12 * Math.cos((45.05 * Math.PI) / 180), 2);
  expect(drawnLake({ outline: [square(5, 65, 0.1, 0.1)], way: [] }).height).toBeCloseTo(height, 6);
  expect(drawnLake({ outline: [], way: [] })).toEqual({ width: 0, height: 0, water: '', way: '' });
});

it('draws every lake at the scale it is given, in pixels or a length of CSS', () => {
  const { width } = drawnLake(mirror);
  expect(shown(<LakeDrawing lake={mirror} color="#fff" perKilometer={4} />)).toContain(`width:${width * 4}px`);
  expect(shown(<LakeDrawing lake={mirror} color="#fff" perKilometer="var(--km)" />)).toContain(`width:calc(${width.toFixed(3)} * var(--km))`);
});

it('draws the way around an open lake dashed, in the same color', () => {
  const drawing = (sums: LapSumsShown) => shown(<LakeDrawing lake={{ ...mirror, sums }} color="#123456" perKilometer={4} />);
  expect(drawing(none)).toContain('class="lake-drawing ahead"');
  expect(drawing(once)).toContain('class="lake-drawing"');
  expect(drawing(none)).toContain('--lake:#123456');
});

it('links a lake only when it has a page', () => {
  const list = { title: 'Lakes worth riding around', text: null, lakes: [mirror, quince] };
  const hrefOf = ({ name }: LakeListed) => (name === 'Mirror Lake' ? '/adventures/around-mirror-lake' : null);
  const page = shown(<LakesView list={list} bar={null} tools={null} hrefOf={hrefOf} onGo={vi.fn()} />);
  expect(page.match(/<a href="\/adventures\/[^"]+"/g)).toEqual(['<a href="/adventures/around-mirror-lake"']);
  expect(page).toContain('1 of 2');
  expect(page).toContain('OpenStreetMap contributors');
  expect(page).not.toContain('<button');
  const tools = { lakeKey: ({ name }: LakeListed) => name, underLake: () => <button>Show the place</button> };
  expect(shown(<LakesView list={list} bar={null} tools={tools} hrefOf={hrefOf} onGo={vi.fn()} />).match(/Show the place/g)).toHaveLength(2);
});

it('has nothing of the owner on a lake without tools', () => {
  const page = shown(<LakeView lake={lake} title="Around Mirror Lake" pictures={pictures} bar={<nav>Back</nav>} tools={null} foot={<p>The end</p>} />);
  for (const said of ['Around Mirror Lake', 'Between two meals.', 'The first time around', 'The pier is missing.', 'src="/pictures/p1-small.webp"', 'OpenStreetMap contributors', 'The end']) expect(page).toContain(said);
  expect(page).not.toMatch(/<button|<form|<input/);
  const tools: LakeTools = { lapKey: ({ name }) => name, underLap: () => <button>Not a lap</button>, underHead: <button>Edit</button>, leftOut: <h2>Not laps</h2> };
  expect(shown(<LakeView lake={lake} title="Mirror Lake" pictures={pictures} bar={null} tools={tools} />)).toMatch(/Edit.*Not a lap.*Not a lap.*Not laps/);
});

it('says in words how often, how far and how long', () => {
  expect(doneText([mirror, quince])).toBe('1 of 2');
  expect(lakeText(mirror)).toBe('96 km around, ridden once');
  expect(lakeText({ ...mirror, sums: { ...once, count: 9 } })).toBe('96 km around, ridden 9 times');
  expect(lakeText(quince)).toBe('6 km around, still to ride');
  expect(lapText(lap)).toBe('14 to 18 June 2021, 5 days. 99 km in 9h 24m, 485 m up.');
  expect(lapText({ ...lap, from: '2025-09-13', to: '2025-09-13', dayCount: 1, elevationGainMeters: null, rideMeters: 182_400 })).toBe('13 September 2025. 99 km in about 9h 24m. Part of a ride of 182 km.');
});
