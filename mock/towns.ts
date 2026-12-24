/** Made-up towns: blocks side by side around the made-up track, one with a hole, reached in this year and the last. */
const DAY = 86400000;
const year = new Date().getUTCFullYear();
const at = (y: number, back: number) => new Date(Date.UTC(y, 0, 20, 10) + back * DAY).toISOString();

/** A closed ring, as the service gives it: latitude, longitude, latitude, … */
const block = (south: number, west: number, north: number, east: number) => [south, west, south, east, north, east, north, west, south, west];

const TOWNS = [
  { id: 'relation/1', name: 'Kettleford', country: 'HU', shape: [block(47.5, 19.0, 47.54, 19.05)], visits: [at(year, -10), at(year - 1, 100), at(year - 1, 40)] },
  { id: 'relation/2', name: 'Lanternham', country: 'HU', shape: [block(47.46, 19.0, 47.5, 19.05)], visits: [at(year, -12)] },
  { id: 'relation/3', name: 'Millbrook', country: 'HU', shape: [block(47.46, 19.05, 47.54, 19.1), block(47.49, 19.07, 47.51, 19.08)], visits: [at(year - 1, 200), at(year - 1, 150)] },
  { id: 'relation/4', name: 'Copperau', country: 'FI', shape: [block(47.47, 18.95, 47.52, 19.0)], visits: [at(year - 1, 90)] },
];

const visited = TOWNS.map(({ visits, ...town }) => ({
  ...town,
  isCollected: true,
  visitCount: visits.length,
  firstVisitAt: visits.at(-1)!,
  lastVisitAt: visits[0],
  visits: visits.map((enteredAt, i) => ({ activity: { id: `a${i + 1}`, name: ['Morning loop', 'Hill repeats', 'Long way home'][i], sport: 'cycling' }, enteredAt, isFirst: i === visits.length - 1 })),
}));

/** Its border was only crossed. */
const passed = [{ ...visited[1], id: 'relation/5', name: 'Saltmarsh', isCollected: false, shape: [block(47.42, 19.0, 47.46, 19.05)] }];
export const passedTowns = () => passed;

export const towns = () => [...visited].sort((a, b) => b.firstVisitAt.localeCompare(a.firstVisitAt));

export const town = (_: unknown, { id }: { id: string }) => [...visited, ...passed].find((t) => t.id === id) ?? null;

export const activityTowns = () => visited.slice(0, 3).map((town, i) => ({ town, enteredAt: town.lastVisitAt, isFirst: i === 1 }));

/** Two counties that meet between the towns. */
export const counties = () => [
  { id: 'relation/11', name: 'Eastshire', country: 'HU', shape: [block(47.42, 19.05, 47.58, 19.16)] },
  { id: 'relation/12', name: 'Westshire', country: 'HU', shape: [block(47.42, 18.9, 47.58, 19.05)] },
];

export const townsStatus = () => ({
  countries: [
    { country: 'FI', towns: 2000, refreshedAt: at(year, -5) },
    { country: 'HU', towns: 3000, refreshedAt: at(year, -5) },
  ],
});
