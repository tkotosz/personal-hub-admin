// Installs the packed file in an empty Vite app, as the site does, checks its types and builds it. The app is made in dist/, below
// this repository's node_modules, where React, MapLibre and Vite come from.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const app = join(root, 'dist/app');
const installed = join(app, 'node_modules/@tkotosz/adventure-kit');
const { name, version, exports: sources } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const packed = join(root, 'dist', `${name.slice(1).replace('/', '-')}-${version}.tgz`);
const run = (command, args) => execFileSync(command, args, { cwd: app, stdio: ['ignore', 'inherit', 'inherit'] });

rmSync(app, { recursive: true, force: true });
mkdirSync(installed, { recursive: true });
run('tar', ['-xzf', packed, '-C', installed, '--strip-components=1']);
const about = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
assert.deepEqual([about.version, Object.keys(about.exports)], [version, Object.keys(sources)]);
const files = readdirSync(installed, { recursive: true });
assert.deepEqual(files.filter((file) => /\.test\.|(?<!\.d)\.tsx?$/.test(file)), [], 'neither tests nor sources');

const FILES = {
  'package.json': JSON.stringify({ name: 'try', private: true, type: 'module' }),
  'tsconfig.json': JSON.stringify({
    compilerOptions: { target: 'es2023', lib: ['es2023', 'dom', 'dom.iterable'], module: 'esnext', moduleResolution: 'bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, types: ['vite/client'] },
    include: ['main.tsx'],
  }),
  'index.html': '<!doctype html><html lang="en"><title>Try</title><div id="root"></div><script type="module" src="/main.tsx"></script></html>',
  'main.tsx': `
import '@tkotosz/adventure-kit/tokens.css';
import '@tkotosz/adventure-kit/styles.css';
import type { HubMap } from '@tkotosz/adventure-kit/engine';
import { areasByZoom, decoded4, setMapWorker, type OnMap } from '@tkotosz/adventure-kit/map';
import { LakesView, LakeView, type LakeShown, type LakesShown } from '@tkotosz/adventure-kit/lakes';
import { TrailView, type TrailShown } from '@tkotosz/adventure-kit/trail';
import { TripView, type TripShown } from '@tkotosz/adventure-kit/trip';
import { useOver, type PhotoShown, type Pictures } from '@tkotosz/adventure-kit/ui';
import { spanOf } from '@tkotosz/adventure-kit/words';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { createRoot } from 'react-dom/client';

setMapWorker(workerUrl);
// what a public API gives: no times, and addresses of pictures
type Photo = PhotoShown & { picture: { small: string; large: string | null } };
const pictures: Pictures<Photo> = { small: (p) => p.picture.small, large: (p) => p.picture.large, clip: (p) => p.picture.small.replace('.webp', '.mp4') };
const photo: Photo = { id: '1', isVideo: false, caption: 'Owl Rock', position: { latitude: 45, longitude: 5 }, width: 1600, height: 1067, picture: { small: '/small.webp', large: null } };
const trip: Omit<TripShown, 'days' | 'cover'> & { cover: Photo; days: (TripShown['days'][number] & { photos: Photo[] })[] } = {
  name: 'The Lantern Way', from: '2026-05-01', to: null, text: null, cover: photo, distanceMeters: 1000, elevationGainMeters: 10,
  days: [{ number: 1, day: '2026-05-01', title: null, note: null, sport: null, activities: [], distanceMeters: 0, durationSeconds: 0, elevationGainMeters: 0, weather: null, towns: [], summits: [], photos: [photo] }],
};
const trail: TrailShown = { name: 'The Lantern Way', kind: 'ON_FOOT', state: 'PLANNED', text: null, distanceMeters: 1000, officialMeters: null, doneMeters: 0, cover: null, stages: [{ number: 1, name: 'Mill – Harbor', distanceMeters: 1000, climbMeters: 10, isDone: false, doneParts: [], route: '_seK_seK_ibE_ibE', heights: [100, 110] }], stamps: [], outings: [] };
const sums = { count: 0, distanceMeters: 0, durationSeconds: 0, fastestSeconds: null, elevationGainMeters: null, firstFrom: null, firstTo: null, lastTo: null, rideMeters: null };
const water = { loopMeters: 1000, outline: ['_seK_seK_ibE_ibE'], way: [], sums };
// what an app has more of a lake comes back to it
const lakes: Omit<LakesShown, 'lakes'> & { lakes: (LakesShown['lakes'][number] & { pageSlug: string | null })[] } = { title: 'Lakes', text: null, lakes: [{ ...water, name: 'Mirror Lake', pageSlug: null }] };
const lake: LakeShown = { ...water, text: null, laps: [] };
export const lakePages = [
  <LakesView list={lakes} bar={null} tools={null} hrefOf={({ pageSlug }) => pageSlug} onGo={(href) => location.assign(href)} />,
  <LakeView lake={lake} title="Around Mirror Lake" pictures={pictures} bar={null} tools={null} />,
];
const content: OnMap = {
  areas: areasByZoom([{ id: 'x', name: 'X', polygons: [[decoded4('_seK_seK_ibE_ibE')]], strength: 0.4 }], [], []),
  adventures: { adventures: [{ id: 'lantern', name: trip.name, note: spanOf(trip.from, trip.to), color: '#4aa8ff', done: [], ahead: [] }], onOpen: (id) => console.log(id) },
};
let map: HubMap | null = null;
export const showMap = async (box: HTMLElement) => {
  const { showHubMap } = await import('@tkotosz/adventure-kit/engine');
  map = showHubMap(box, { content, focus: null, view: null, covered: 0, isFixed: true }, () => undefined, () => undefined);
};
function Page() {
  const [over, open] = useOver<'trail'>();
  return over === null ? <TripView trip={trip} pictures={pictures} bar={<button onClick={() => open('trail')}>The trail</button>} tools={null} /> : <TrailView trail={trail} pictures={pictures} bar={null} tools={null} />;
}
// @ts-expect-error the types are there: a trip has more than a name
export const wrong = <TripView trip={{ name: 'T' }} pictures={pictures} bar={null} tools={null} />;
createRoot(document.querySelector('#root')!).render(<Page />);
void showMap(document.body);
addEventListener('pagehide', () => map?.remove());
`,
};
for (const [file, content] of Object.entries(FILES)) writeFileSync(join(app, file), content);
run('npx', ['tsc', '-p', '.']);
run('npx', ['vite', 'build', '--logLevel', 'warn']);

const assets = readdirSync(join(app, 'dist/assets'));
const text = (pattern) => assets.filter((file) => pattern.test(file)).map((file) => readFileSync(join(app, 'dist/assets', file), 'utf8'));
assert.ok(assets.some((file) => file.startsWith('maplibre-gl-worker')), 'the worker is a file of its own');
assert.ok(text(/\.css$/).some((css) => ['.trip-day', '.trail-strip', '.lake-drawing', '.adventure-label', '--accent'].every((rule) => css.includes(rule))), 'the styles are there');
const first = text(/^index-.*\.js$/).join('');
assert.ok(first.includes('Weather data by Open-Meteo.com'), 'the pages are in the first file');
assert.ok(!first.includes('cooperativeGestures'), 'MapLibre comes only with a map');
console.log(`${name} ${version}: installed in an empty Vite app and built`);
