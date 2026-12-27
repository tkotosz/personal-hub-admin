/** Made-up summits: three peaks and a pass around the made-up track, reached in this year and the last. */
const DAY = 86400000;
const year = new Date().getUTCFullYear();
const at = (y: number, back: number) => new Date(Date.UTC(y, 0, 20, 10) + back * DAY).toISOString();

const PEAKS = [
  { id: 'node/1', kind: 'PEAK', name: 'Kettle Hill', elevationMeters: 437, latitude: 47.52, longitude: 19.02, visits: [at(year, -10), at(year - 1, 100), at(year - 1, 40)] },
  { id: 'node/2', kind: 'PEAK', name: 'Lantern Rock', elevationMeters: null, latitude: 47.49, longitude: 19.08, visits: [at(year, -12)] },
  { id: 'node/3', kind: 'PASS', name: 'Millstone Saddle', elevationMeters: 612, latitude: 47.51, longitude: 19.06, visits: [at(year - 1, 200), at(year - 1, 150)] },
  { id: 'node/4', kind: 'PEAK', name: 'Copper Top', elevationMeters: 1204, latitude: 47.47, longitude: 19.0, visits: [at(year - 1, 90)] },
];

const visited = PEAKS.map(({ visits, ...peak }) => ({
  ...peak,
  visitCount: visits.length,
  firstVisitAt: visits.at(-1)!,
  lastVisitAt: visits[0],
  visits: visits.map((reachedAt, i) => ({ activity: { id: `a${i + 1}`, name: ['Morning loop', 'Hill repeats', 'Long way home'][i], sport: 'hiking' }, reachedAt, distanceMeters: 12.5, isFirst: i === visits.length - 1 })),
}));

export const summits = () => [...visited].sort((a, b) => b.firstVisitAt.localeCompare(a.firstVisitAt));

/** The peaks of a made-up country around them: the reached ones, and a ring of others lower and lower. */
const LEFT = ['Anvil Top', 'Birch Knob', 'Cinder Peak', 'Drum Hill', 'Ember Rock'];
const ring = Array.from({ length: 60 }, (_, i) => ({
  id: `node/${100 + i}`,
  name: i < LEFT.length ? LEFT[i] : `Ridge ${i}`,
  // the last few have no height on the map
  elevationMeters: i >= 57 ? null : 1190 - i * 18,
  latitude: 47.5 + 0.12 * Math.sin(i / 3) * (0.4 + i / 100),
  longitude: 19.04 + 0.2 * Math.cos(i / 3) * (0.4 + i / 100),
  isReached: false,
}));

export const peaks = (_: unknown, { country }: { country: string }) =>
  country !== 'HU' ? [] : [...PEAKS.filter((p) => p.kind === 'PEAK').map(({ kind: _kind, visits: _visits, ...peak }) => ({ ...peak, isReached: true })), ...ring];

export const activitySummits = () => visited.slice(0, 2).map((summit, i) => ({ summit, reachedAt: summit.lastVisitAt, distanceMeters: 12.5, isFirst: i === 1 }));

export const summitsStatus = () => ({
  countries: [{ country: 'AT', peaks: 0, refreshedAt: at(year, -5) }, { country: 'HU', peaks: 64, refreshedAt: at(year, -5) }],
  activitiesWithoutPeaksAround: [{ id: 'a9', name: 'Beach run', startedAt: at(year - 1, 60) }],
});
