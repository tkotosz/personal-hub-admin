import { decoded } from '../activities/polyline.ts';
import type { Coordinate, Shaded, ShadedView } from '../activities/trackMap.ts';
import { count } from '../ui/format.ts';
import { boxOf, doMeet, polygonsOf, type Box, type Ring } from '../towns/api.ts';
import type { AnyCountry, Explored, Shapes } from './api.ts';

/** The rules of Explore's pages, without React: addresses, words and what the map shows. */

// ---- addresses ----

export type Level = { at: 'world' } | { at: 'country'; code: string } | { at: 'region'; id: string };

/** `/explore`, `/explore/FR` and `/explore/FR/123`; null for anything else. */
export function levelOf(path: string): Level | null {
  if (path === '/explore' || path === '/explore/') return { at: 'world' };
  const [, code, region] = /^\/explore\/([A-Z]{2})(?:\/(\d+|[A-Z]{2}))?\/?$/.exec(path) ?? [];
  if (code === undefined) return null;
  if (region === undefined) return { at: 'country', code };
  if (/^\d+$/.test(region)) return { at: 'region', id: `relation/${region}` };
  // a country without regions is its own one
  return region === code ? { at: 'region', id: code } : null;
}

export const countryPath = (code: string): string => `/explore/${code}`;
export const regionPath = (code: string, id: string): string => `/explore/${code}/${id.replace(/^relation\//, '')}`;

// ---- in words ----

export const many = (n: number, one: string, more: string): string => `${count(n)} ${n === 1 ? one : more}`;
export const daysText = (n: number): string => many(n, 'day', 'days');
export const regionsText = (visited: number, all: number): string => `${count(visited)} of ${many(all, 'region', 'regions')}`;

/** `1 May 2026` for `2026-05-01`, whatever the time zone. */
export const dayText = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** What there is to say of a mark; null when the activities and photos say it all. */
export function markText({ visited, firstDay, mark }: Pick<Explored, 'visited' | 'firstDay' | 'mark'>): string | null {
  if (mark !== null && !mark.been) return 'you said you were not here';
  // also a country with nothing but a region marked by hand
  if (visited && firstDay === null) return mark?.year ? `only marked by you, ${mark.year}` : 'only marked by you';
  return null;
}

const simple = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The countries still to add whose name has the words in it, those that begin with them first. */
export function toAdd(countries: AnyCountry[], words: string): AnyCountry[] {
  const wanted = simple(words.trim());
  const begins = (c: AnyCountry) => simple(c.name).startsWith(wanted);
  return countries.filter((c) => !c.visited && simple(c.name).includes(wanted)).sort((a, b) => Number(begins(b)) - Number(begins(a)));
}

// ---- on the map ----

type Place = Pick<Explored, 'name' | 'visited' | 'dayCount'> & { id: string };

/** One alone has nothing to be compared with: light, so that the map shows through. */
const ALONE = 0.25;

/** The places with their borders: a visited one the stronger the more days, on a scale where 1 and 10 are as far apart as 10 and 100. */
export function shaded(places: Place[], shapes: Map<string, Ring[][]>): Shaded[] {
  const most = Math.max(1, ...places.map((p) => p.dayCount));
  const strengthOf = (days: number) => (places.length === 1 ? ALONE : Math.log(1 + days) / Math.log(1 + most));
  return places.flatMap(({ id, name, visited, dayCount }) => {
    const polygons = shapes.get(id) ?? [];
    return polygons.length === 0 ? [] : [{ id, name, polygons, strength: visited ? strengthOf(dayCount) : null }];
  });
}

export const drawable = (shapes: Shapes): Map<string, Ring[][]> => new Map([...shapes].map(([id, rings]) => [id, polygonsOf(rings.map(decoded))]));

/** Land this many degrees apart belongs together: Corsica to France, but not Réunion. */
const TOGETHER = 4;

/** What to show of the areas: all of them, but far islands only where the owner was. */
export function viewOf(areas: Shaded[]): ShadedView {
  const visited = areas.filter((a) => a.strength !== null);
  const parts = visited.length === areas.length ? [] : [mainPart(areas.flatMap((a) => a.polygons))];
  return { areas, corners: [...parts, ...visited.map((a) => mainPart(a.polygons))].flatMap(cornersOf) };
}

const cornersOf = ({ west, south, east, north }: Box): Coordinate[] => [[west, south], [east, north]];

/** The box around the largest group of polygons that lie close together. */
export function mainPart(polygons: Ring[][]): Box {
  let groups: { box: Box; size: number }[] = [];
  for (const [outer] of polygons) {
    const own = { box: boxOf(outer), size: sizeOf(outer) };
    const isNear = (g: { box: Box }) => doMeet(g.box, own.box, TOGETHER);
    // it may bring some of them together
    groups = [...groups.filter((g) => !isNear(g)), groups.filter(isNear).reduce(together, own)];
  }
  return groups.reduce((a, b) => (b.size > a.size ? b : a)).box;
}

const together = (a: { box: Box; size: number }, b: { box: Box; size: number }) => ({
  box: { west: Math.min(a.box.west, b.box.west), south: Math.min(a.box.south, b.box.south), east: Math.max(a.box.east, b.box.east), north: Math.max(a.box.north, b.box.north) },
  size: a.size + b.size,
});

/** How large a ring is, to compare it: degrees, narrower away from the equator. */
function sizeOf(ring: Ring): number {
  let [twice, latitudes] = [0, 0];
  ring.forEach(([x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    twice += x * nextY - nextX * y;
    latitudes += y;
  });
  return (Math.abs(twice) / 2) * Math.cos((latitudes / ring.length) * (Math.PI / 180));
}
