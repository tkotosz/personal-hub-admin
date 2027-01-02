import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { encoded } from '../map/polyline.ts';
import type { Fact, Pictures, PhotoShown } from '../ui/index.ts';
import { drawnLake, LakeDrawing, LakesView, LakeView, type LakeListed, type LakeShown, type LakesShown, type LakeTools, type LapShown, type LapSumsShown } from './index.ts';
import { aboutLake, doneText, lakeFacts, lapHours, lapLabel, lapText, lapTime, leftText, listedFacts, slidesOf } from './words.ts';

const square = (west: number, south: number, wide: number, high: number) => encoded([[west, south], [west + wide, south], [west + wide, south + high], [west, south + high], [west, south]]);
const none: LapSumsShown = { count: 0, distanceMeters: 0, durationSeconds: 0, fastestSeconds: null, elevationGainMeters: null, firstFrom: null, firstTo: null, lastTo: null, rideMeters: null };
const once: LapSumsShown = { ...none, count: 1, distanceMeters: 96_000, durationSeconds: 18_000, fastestSeconds: 18_000, elevationGainMeters: 450, firstFrom: '2025-06-07', firstTo: '2025-06-07', lastTo: '2025-06-07' };
const mirror: LakeListed = { name: 'Mirror Lake', loopMeters: 96_000, outline: [square(5, 45, 0.3, 0.1)], way: [square(4.99, 44.99, 0.32, 0.12)], sums: once };
const quince: LakeListed = { name: 'Quince Pond', loopMeters: 6_000, outline: [square(5, 45, 0.02, 0.01)], way: [], sums: none };
const photo: PhotoShown = { id: 'p1', isVideo: false, caption: null, position: null, width: 1600, height: 1067 };
const lap: LapShown = { name: 'The first time around', from: '2021-06-14', to: '2021-06-18', dayCount: 5, distanceMeters: 99_400, durationSeconds: 33_840, elevationGainMeters: 485, rideMeters: null, isFastest: false, notFastestBecause: null, route: mirror.way, photos: [photo] };
const quick: LapShown = { ...lap, name: 'The quick one', from: '2024-05-01', to: '2024-05-01', dayCount: 1, distanceMeters: 92_600, durationSeconds: 16_020, elevationGainMeters: 430, photos: [], notFastestBecause: 'The pier is missing.' };
const lake: LakeShown = { ...mirror, text: 'Between two meals.', sums: { ...once, count: 2 }, laps: [lap, quick] };
const list: LakesShown = { title: 'Lakes worth riding around', text: null, lakes: [mirror, quince] };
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
  const { width, height } = drawnLake(mirror);
  const inPixels = shown(<LakeDrawing lake={mirror} color="#fff" perKilometer={4} />);
  expect(inPixels).toContain(`--wide:${width * 4}px`);
  expect(inPixels).toContain(`height:${height * 4}px`);
  expect(shown(<LakeDrawing lake={mirror} color="#fff" perKilometer="var(--km)" />)).toContain(`--wide:calc(${width.toFixed(3)} * var(--km))`);
});

it('draws the way around an open lake dashed, in the same color', () => {
  const drawing = (sums: LapSumsShown) => shown(<LakeDrawing lake={{ ...mirror, sums }} color="#123456" perKilometer={4} />);
  expect(drawing(none)).toContain('class="lake-drawing ahead"');
  expect(drawing(once)).toContain('class="lake-drawing"');
  expect(drawing(none)).toContain('--lake:#123456');
});

it('shows all lakes at one scale, set by the two widest and the highest', () => {
  const page = shown(<LakesView list={{ ...list, lakes: [quince, mirror, { ...mirror, name: 'Fog Mere', way: [] }] }} bar={null} tools={null} hrefOf={() => null} onGo={vi.fn()} />);
  const [withWay, water] = [drawnLake(mirror), drawnLake({ ...mirror, way: [] })];
  expect(page).toContain(`--row:${withWay.width + water.width};--high:${withWay.height}`);
  expect(page.match(/\* var\(--km\)\);height/g)).toHaveLength(3);
});

it('has those ridden around before those still to ride, and links a lake only when it has a page', () => {
  const hrefOf = ({ name }: LakeListed) => (name === 'Mirror Lake' ? '/adventures/around-mirror-lake' : null);
  const page = shown(<LakesView list={list} bar={null} tools={null} hrefOf={hrefOf} onGo={vi.fn()} />);
  expect(page.match(/<a href="\/adventures\/[^"]+"/g)).toEqual(['<a href="/adventures/around-mirror-lake"']);
  expect(page).toMatch(/1 of 2.*ridden around.*1 to go, 6 km.*Ridden around.*96 km around\. 7 June 2025\..*Still to ride.*Show Quince Pond on the map/);
  expect(page).toContain('OpenStreetMap contributors');
  expect(page).toContain('--trail:#e3c02f');
  const tools = { lakeKey: ({ name }: LakeListed) => name, underLake: () => <button>Show the place</button> };
  expect(page).not.toContain('Show the place');
  expect(shown(<LakesView list={list} bar={null} tools={tools} hrefOf={hrefOf} onGo={vi.fn()} />).match(/Show the place/g)).toHaveLength(2);
});

it('leaves out the part of the list that has no lake', () => {
  const page = (lakes: LakeListed[]) => shown(<LakesView list={{ ...list, lakes }} bar={null} tools={null} hrefOf={() => null} onGo={vi.fn()} />);
  expect(page([quince])).not.toContain('<h2>Ridden around');
  expect(page([mirror])).not.toContain('<h2>Still to ride');
  expect(page([mirror])).toContain('None left to ride');
  expect(page([])).toContain('No lake is on the list yet.');
  expect(page([])).not.toContain('0 of 0');
});

const buttons = (page: string) => [...page.matchAll(/<button[^>]*aria-label="([^"]*)" aria-pressed="(\w+)"/g)].map(([, label, pressed]) => [label, pressed]);

it('has a bar for each lap, with a star on one that does not count as the fastest', () => {
  const page = shown(<LakeView lake={lake} title="Around Mirror Lake" pictures={pictures} bar={<nav>Back</nav>} tools={null} foot={<p>The end</p>} />);
  expect(buttons(page)).toEqual([['The first time around, 14 to 18 June 2021, 5 days', 'false'], ['The quick one, 1 May 2024, 4h 27m, does not count as the fastest', 'false']]);
  expect(page.match(/--part:[\d.]+/g)).toEqual(['--part:1', `--part:${16_020 / 33_840}`]);
  expect(page).toMatch(/<span>2021<\/span>.*<span>2024<\/span>.*4h 27m \*.*\* It does not count as the fastest\./);
  for (const said of ['Around Mirror Lake', 'Between two meals.', 'src="/pictures/p1-small.webp"', 'OpenStreetMap contributors', 'The end', '--trail:#2bbfae']) expect(page).toContain(said);
});

it('tells all of a single lap at once', () => {
  const page = shown(<LakeView lake={{ ...lake, sums: once, laps: [quick] }} title="Around Mirror Lake" pictures={pictures} bar={null} tools={null} />);
  expect(buttons(page)).toEqual([]);
  expect(page).toMatch(/1 May 2024\. 93 km in 4h 27m, 430 m up\..*\* The pier is missing\./);
});

it('says that a lake is still to ride, with nothing of laps', () => {
  const page = shown(<LakeView lake={{ ...lake, sums: none, laps: [] }} title="Mirror Lake" pictures={pictures} bar={null} tools={null} />);
  expect(page).toContain('96 km around. Still to ride.');
  expect(page).not.toMatch(/Time in the saddle|trail-facts|lake-laps/);
});

it('has what is the owner\'s only with tools', () => {
  const tools: LakeTools = { lapKey: ({ name }) => name, underLap: () => <button>Not a lap</button>, underHead: <button>Edit</button>, leftOut: <h2>Not laps</h2> };
  const page = (given: LakeTools | null) => shown(<LakeView lake={{ ...lake, sums: once, laps: [quick] }} title="Mirror Lake" pictures={pictures} bar={null} tools={given} />);
  expect(page(tools)).toMatch(/Edit.*Not a lap.*Not laps/);
  expect(page(null)).not.toMatch(/Edit|Not a lap|Not laps|<form|<input/);
});

it('says how many are left, and how far they are', () => {
  expect([doneText([mirror, quince]), leftText([mirror, quince, quince])]).toEqual(['1 of 2', '2 to go, 12 km']);
  expect([doneText([mirror]), leftText([mirror])]).toEqual(['1 of 1', 'None left to ride']);
});

it('says when a lake was ridden around, and on how long a ride when it was only a part of one', () => {
  const about = (sums: Partial<LapSumsShown>) => aboutLake({ loopMeters: 96_000, sums: { ...once, ...sums } });
  expect(about({})).toBe('96 km around. 7 June 2025.');
  expect(about(none)).toBe('96 km around.');
  expect(about({ firstFrom: '2021-06-14', firstTo: '2021-06-18', lastTo: '2021-06-18' })).toBe('96 km around. 14 to 18 June 2021.');
  expect(about({ count: 9, firstFrom: '2021-06-14', firstTo: '2021-06-18', lastTo: '2026-10-04' })).toBe('96 km around. First in June 2021, last on 4 October 2026.');
  expect(about({ count: 2, lastTo: '2026-10-04' })).toBe('96 km around. First on 7 June 2025, last on 4 October 2026.');
  expect(about({ rideMeters: 182_400 })).toBe('96 km around. 7 June 2025: 96 km, on a ride of 182 km.');
  expect(about({ count: 2, lastTo: '2026-10-04', rideMeters: 182_400 })).toBe('96 km around. First on 7 June 2025, last on 4 October 2026, on a ride of 182 km.');
});

it('has the numbers of a lake on the list and on its own page', () => {
  const said = (facts: Fact[]) => facts.map(({ number, text }) => `${number} ${text}`);
  const often: LapSumsShown = { ...once, count: 9, distanceMeters: 873_200, durationSeconds: 187_000 };
  expect(said(listedFacts(once))).toEqual(['5h 00m on the way', '450 meters up']);
  expect(said(listedFacts(often))).toEqual(['9 times around', '5h 00m fastest', '450 meters up']);
  expect(said(listedFacts({ ...often, fastestSeconds: null }))).toEqual(['9 times around', '873 km in all', '450 meters up']);
  expect(said(listedFacts({ ...once, rideMeters: 182_400 }))).toEqual([]);
  expect(said(listedFacts({ ...often, rideMeters: 182_400 }))).toEqual(['9 times around', '873 km in all']);
  expect(said(lakeFacts(often))).toEqual(['9 times around', '5h 00m fastest', '873 km in all', '52 hours']);
  expect(said(lakeFacts(once))).toEqual(['5h 00m on the way', '96 km around', '450 meters up']);
  expect(said(lakeFacts({ ...once, fastestSeconds: null, elevationGainMeters: null, rideMeters: 182_400 }))).toEqual(['~5h 00m on the way', '96 km around']);
});

it('says of a lap when it was, how long it took, and what it was a part of', () => {
  expect(lapText(lap)).toBe('14 to 18 June 2021, 5 days. 99 km in 9h 24m, 485 m up.');
  const part: LapShown = { ...quick, notFastestBecause: null, elevationGainMeters: null, rideMeters: 182_400 };
  expect(lapText(part)).toBe('1 May 2024. 93 km in about 4h 27m. On a ride of 182 km.');
  expect([lap, quick, part].map(lapTime)).toEqual(['5 days', '4h 27m *', '~4h 27m']);
  expect(lapLabel(part)).toBe('The quick one, 1 May 2024, about 4h 27m');
  expect(lapLabel({ ...part, rideMeters: null, isFastest: true })).toBe('The quick one, 1 May 2024, 4h 27m, the fastest');
});

it('cuts the time of a lap to whole minutes', () => {
  expect([17_018, 17_040, 3_599, 0].map(lapHours)).toEqual(['4h 43m', '4h 44m', '59m', '0m']);
  expect(lapTime({ ...quick, durationSeconds: 17_018, notFastestBecause: null })).toBe('4h 43m');
  expect(lakeFacts({ ...once, count: 2, fastestSeconds: 17_018 })[1].number).toBe('4h 43m');
});

it('names the lap of each photo', () => {
  expect(slidesOf([quick, lap]).map(({ photo: { id }, about }) => [id, about])).toEqual([['p1', 'The first time around, 14 to 18 June 2021']]);
});
