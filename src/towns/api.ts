import { graphql } from '../api.ts';

/** A town or village with its own local government, from the activities service (OpenStreetMap's data). */
export type Town = {
  /** OpenStreetMap's, such as `relation/123`. */
  id: string;
  name: string;
  /** ISO code, such as `HU`. */
  country: string;
};

export type TownVisit = { activity: { id: string; name: string; sport: string }; enteredAt: string; isFirst: boolean };

/** Whether it is collected, so an activity came near its center; the visits of one that is not only crossed its border. */
export type VisitedTown = Town & { isCollected: boolean; visitCount: number; firstVisitAt: string; lastVisitAt: string };

export type OpenedTown = VisitedTown & { visits: TownVisit[] };

/** A town as an activity went into it. */
export type EnteredTown = { town: Town; enteredAt: string; isFirst: boolean };

export type TownsStatus = { countries: { country: string; towns: number; refreshedAt: string }[] };

const TOWN = 'id name country';
const VISITED = `${TOWN} isCollected visitCount firstVisitAt lastVisitAt`;
/** What an activity's `towns` are asked for. */
export const ENTERED = `town { ${TOWN} } enteredAt isFirst`;

export type Towns = { towns: VisitedTown[]; passedTowns: Town[]; townsStatus: TownsStatus };

/** Every collected town, the newest first, those only passed, and what the hub knows of the map's towns. */
export async function loadTowns(token: string): Promise<Towns> {
  return graphql(
    token,
    `query Towns {
      towns { ${VISITED} }
      passedTowns { ${TOWN} }
      townsStatus { countries { country towns refreshedAt } }
    }`,
  );
}

/** One town with its visits, and its border; null: no activity crossed its border. */
export async function loadTown(token: string, id: string): Promise<{ town: OpenedTown; borders: Borders } | null> {
  const { town } = await graphql<{ town: (OpenedTown & { shape: number[][] }) | null }>(
    token,
    `query Town($id: ID!) { town(id: $id) { ${VISITED} shape visits { activity { id name sport } enteredAt isFirst } } }`,
    { id },
  );
  return town && { town, borders: new Map([[town.id, polygons(town.shape)]]) };
}

export type Ring = [longitude: number, latitude: number][];

type Shape = { id: string; shape: number[][] };

/** Towns' borders by id. */
export type Borders = Map<string, Ring[][]>;

/** The towns' borders and the lines of the counties around them, for the map: asked for apart from the list, which need not wait for them. */
export async function loadBorders(token: string): Promise<{ borders: Borders; counties: Ring[] }> {
  const { towns, passedTowns, counties } = await graphql<{ towns: Shape[]; passedTowns: Shape[]; counties: { shape: number[][] }[] }>(
    token,
    'query TownBorders { towns { id shape } passedTowns { id shape } counties { shape } }',
  );
  return { borders: new Map([...towns, ...passedTowns].map((t) => [t.id, polygons(t.shape)])), counties: linesOnce(counties.flatMap((c) => c.shape.map(places))) };
}

/** A ring as the service gives it: latitude, longitude, latitude, … */
const places = (flat: number[]): Ring => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i + 1], flat[2 * i]]);

/** The rings as lines, what two of them share only once: drawn twice, a see-through line is brighter there. */
export function linesOnce(rings: Ring[]): Ring[] {
  const drawn = new Set<string>();
  const lines: Ring[] = [];
  for (const ring of rings) {
    let line: Ring = [];
    for (let i = 0; i < ring.length; i++) {
      const ends = [ring[i], ring[(i + 1) % ring.length]];
      const [from, to] = ends.map(String);
      if (from === to) continue; // a closed ring's last corner is its first
      const key = from < to ? `${from} ${to}` : `${to} ${from}`;
      if (drawn.has(key)) {
        line = [];
        continue;
      }
      drawn.add(key);
      if (line.length === 0) lines.push((line = [ends[0]]));
      line.push(ends[1]);
    }
  }
  return lines;
}

/** The service's rings (each latitude, longitude, latitude, …) as polygons. */
export const polygons = (shape: number[][]): Ring[][] => polygonsOf(shape.map(places));

/** Rings as polygons: an outer ring first, then its holes. A ring inside an odd number of others is a hole of the smallest of them. */
export function polygonsOf(rings: Ring[]): Ring[][] {
  const boxes = rings.map(boxOf);
  // a country has hundreds of islands: most pairs are told apart by their boxes
  const around = rings.map((ring, i) => rings.filter((other, j) => other !== ring && doMeet(boxes[i], boxes[j]) && isInside(ring, other)));
  const found = new Map<Ring, Ring[]>(rings.filter((_, i) => around[i].length % 2 === 0).map((ring) => [ring, [ring]]));
  rings.forEach((ring, i) => {
    if (around[i].length % 2 === 0) return;
    // The smallest ring around it has the most rings around itself.
    const outer = around[i].reduce((a, b) => (around[rings.indexOf(b)].length > around[rings.indexOf(a)].length ? b : a));
    found.get(outer)?.push(ring);
  });
  return [...found.values()];
}

export type Box = { west: number; south: number; east: number; north: number };

export function boxOf(ring: Ring): Box {
  const box = { west: Infinity, south: Infinity, east: -Infinity, north: -Infinity };
  for (const [x, y] of ring) {
    box.west = Math.min(box.west, x);
    box.south = Math.min(box.south, y);
    box.east = Math.max(box.east, x);
    box.north = Math.max(box.north, y);
  }
  return box;
}

/** Whether two boxes have a place in common, or are at most so many degrees apart. */
export const doMeet = (a: Box, b: Box, apart = 0): boolean =>
  a.west - apart <= b.east && b.west - apart <= a.east && a.south - apart <= b.north && b.south - apart <= a.north;

/** Whether a ring lies in another: most of its points do, as the two may share some. */
function isInside(ring: Ring, other: Ring): boolean {
  return ring.filter((point) => holds(other, point)).length * 2 > ring.length;
}

function holds(ring: Ring, [x, y]: Ring[number]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export type Order = 'newest' | 'visits' | 'name';

/** The towns in the order asked for. */
export function inOrder(towns: VisitedTown[], order: Order): VisitedTown[] {
  const newest = (a: VisitedTown, b: VisitedTown) => Date.parse(b.firstVisitAt) - Date.parse(a.firstVisitAt);
  const by = {
    newest,
    visits: (a: VisitedTown, b: VisitedTown) => b.visitCount - a.visitCount || newest(a, b),
    name: (a: VisitedTown, b: VisitedTown) => a.name.localeCompare(b.name, 'hu'),
  };
  return [...towns].sort(by[order]);
}

/** The year a town was entered first, in the browser's time zone. */
export const yearOf = (town: Pick<VisitedTown, 'firstVisitAt'>): number => new Date(town.firstVisitAt).getFullYear();

/** How many towns were new in each year that had any, the latest year first. */
export function newPerYear(towns: VisitedTown[]): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const t of towns) counts.set(yearOf(t), (counts.get(yearOf(t)) ?? 0) + 1);
  return [...counts].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
}

const countries = new Intl.DisplayNames('en', { type: 'region' });
/** `Hungary` for `HU`. */
export const countryName = (code: string): string => countries.of(code) ?? code;

export const townPath = (id: string): string => `/towns?town=${encodeURIComponent(id)}`;
