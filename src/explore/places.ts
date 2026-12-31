import { decoded } from '../activities/polyline.ts';
import { activeFilters, addressWith, NO_FILTERS, type Filters } from '../activities/filters.ts';
import type { Area, AreaLevel, Coordinate } from '../map/types.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';
import { count } from '../ui/format.ts';
import type { AnyCountry, Explored, PlacedTown, Shapes, Town, WithTowns } from './api.ts';
import { boxOf, doMeet, polygonsOf, type Box, type Ring } from './shapes.ts';

/** The rules of Explore's pages, without React: addresses, words and what the map shows. */

// ---- addresses ----

export type Level = { at: 'world' } | { at: 'country'; code: string } | { at: 'region'; id: string } | { at: 'towns' } | { at: 'town'; id: string };

/** `/map/places`, `/map/places/FR`, `/map/places/FR/123`, `/map/places/towns` and `/map/places/towns/123`; null for anything else. */
export function levelOf(path: string): Level | null {
  if (path === WORLD_PATH || path === `${WORLD_PATH}/`) return { at: 'world' };
  const [towns, town] = /^\/map\/places\/towns(?:\/(\d+))?\/?$/.exec(path) ?? [];
  if (towns !== undefined) return town === undefined ? { at: 'towns' } : { at: 'town', id: `relation/${town}` };
  const [, code, region] = /^\/map\/places\/([A-Z]{2})(?:\/(\d+|[A-Z]{2}))?\/?$/.exec(path) ?? [];
  if (code === undefined) return null;
  if (region === undefined) return { at: 'country', code };
  if (/^\d+$/.test(region)) return { at: 'region', id: `relation/${region}` };
  // a country without regions is its own one
  return region === code ? { at: 'region', id: code } : null;
}

export const WORLD_PATH = MAP_PATHS.places;
export const countryPath = (code: string): string => `${WORLD_PATH}/${code}`;
export const regionPath = (code: string, id: string): string => `${WORLD_PATH}/${code}/${numberOf(id)}`;
export const townPath = (id: string): string => `${TOWNS_PATH}/${numberOf(id)}`;
const TOWNS_PATH = `${WORLD_PATH}/towns`;
const numberOf = (id: string): string => id.replace(/^relation\//, '');

/** The page of an area on the map of the world. A country none of whose towns are known is there as a whole among the regions. */
export function areaPath(level: AreaLevel, id: string, towns: Pick<PlacedTown, 'regionId' | 'countryCode'>[]): string {
  if (level === 'towns') return townPath(id);
  const country = level === 'regions' ? towns.find((t) => t.regionId === id)?.countryCode : undefined;
  return country === undefined ? countryPath(id) : regionPath(country, id);
}

/** What All towns shows of them, beside the filters: in which order, and only those new in a year. */
export type TownChoice = { order: TownOrder; year: number | null };
export type TownOrder = 'newest' | 'days' | 'name';

export const hasPeriod = (filters: Filters): boolean => activeFilters(filters).some((f) => f.key === 'period');

/** The choice in an address. The years are only there without a period, which has years of its own. */
export function townChoiceOf(search: URLSearchParams, filters: Filters): TownChoice {
  const order = search.get('order');
  const year = /^\d{4}$/.exec(search.get('year') ?? '');
  // `visits` is what the most days were called in older addresses
  return { order: order === 'days' || order === 'visits' ? 'days' : order === 'name' ? 'name' : 'newest', year: year === null || hasPeriod(filters) ? null : Number(year[0]) };
}

export function townsAddress(filters: Filters, { order, year }: TownChoice = { order: 'newest', year: null }): string {
  const address = addressWith(TOWNS_PATH, filters);
  const said = [order !== 'newest' && `order=${order}`, year !== null && !hasPeriod(filters) && `year=${year}`].filter((part) => part !== false);
  return said.length === 0 ? address : `${address}${address.includes('?') ? '&' : '?'}${said.join('&')}`;
}

/** The towns' address of today for `/towns` with its query, where they were at first. */
export function movedTown(search: URLSearchParams): string {
  const town = search.get('town') ?? '';
  return /^relation\/\d+$/.test(town) ? townPath(town) : townsAddress(NO_FILTERS, townChoiceOf(search, NO_FILTERS));
}

// ---- in words ----

export const many = (n: number, one: string, more: string): string => `${count(n)} ${n === 1 ? one : more}`;
export const daysText = (n: number): string => many(n, 'day', 'days');
export const regionsText = (visited: number, all: number): string => `${count(visited)} of ${many(all, 'region', 'regions')}`;
/** Null where there is none, or none is known. */
export const townsText = ({ townCount, visitedTownCount }: WithTowns): string | null => (townCount ? `${count(visitedTownCount)} of ${many(townCount, 'town', 'towns')}` : null);
/** Where a town is; a country without regions is its own one. */
export const whereText = ({ regionName, countryName }: Pick<PlacedTown, 'regionName' | 'countryName'>): string => (regionName === countryName ? countryName : `${regionName} · ${countryName}`);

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

// ---- lists of towns ----

/** The towns in the order asked for; alike ones stay as they were. One without a day, only marked by hand, is not new. */
export function inOrder<T extends Town>(towns: T[], order: TownOrder): T[] {
  const newest = (a: Town, b: Town) => (b.firstDay ?? '').localeCompare(a.firstDay ?? '');
  const by = {
    newest,
    days: (a: Town, b: Town) => b.dayCount - a.dayCount || newest(a, b),
    name: (a: Town, b: Town) => a.name.localeCompare(b.name, 'hu'),
  };
  return towns.toSorted(by[order]);
}

/** The year the owner was in a town first; null when only a mark says that they were. */
export const yearOf = ({ firstDay }: Pick<Town, 'firstDay'>): number | null => (firstDay === null ? null : Number(firstDay.slice(0, 4)));

/** How many of what there is of each, the most first. */
function counted<T>(all: T[]): [T, number][] {
  const counts = new Map<T, number>();
  for (const one of all) counts.set(one, (counts.get(one) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** How many towns were new in each year that had any, the latest year first. */
export const newPerYear = (towns: Pick<Town, 'firstDay'>[]): { year: number; count: number }[] =>
  counted(towns.map(yearOf).filter((year) => year !== null)).map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);

/** `90 in France, 30 in Japan`; null when they are all in one country. */
export function perCountry(towns: Pick<PlacedTown, 'countryName'>[]): string | null {
  const counts = counted(towns.map((t) => t.countryName));
  return counts.length < 2 ? null : counts.map(([country, n]) => `${count(n)} in ${country}`).join(', ');
}

// ---- on the map ----

type Place = Pick<Explored, 'name' | 'visited' | 'dayCount'> & WithTowns & { id: string };
/** What makes the color of a place stronger. */
export type Measure = 'days' | 'towns';

/** One alone has nothing to be compared with: light, so that the map shows through. */
const ALONE = 0.25;

/** Days on a scale where 1 and 10 are as far apart as 10 and 100. */
const daysOf = ({ dayCount }: Place): number => Math.log(1 + dayCount);
const shareOf = ({ townCount, visitedTownCount }: Place): number => (townCount ? visitedTownCount / townCount : 0);

/** The places with their borders: a visited one the stronger the more days, or the more of its towns were visited, next to the one with the most. */
export function shaded(places: Place[], shapes: Map<string, Ring[][]>, by: Measure = 'days'): Area[] {
  const amountOf = by === 'towns' ? shareOf : daysOf;
  // not zero, to divide by
  const most = Math.max(...places.map(amountOf)) || 1;
  return drawnAs(places, shapes, (p) => (!p.visited ? null : places.length === 1 ? ALONE : amountOf(p) / most));
}

/** Strong enough to stand out from one only passed, light enough for the map under it. */
const VISITED_TOWN = 0.65;

/** The towns with their borders: visited, pale where only the border was crossed, and the others without color. */
export const townAreas = (towns: Pick<Town, 'id' | 'name' | 'visited' | 'passed'>[], shapes: Map<string, Ring[][]>): Area[] =>
  drawnAs(towns, shapes, (t) => (t.visited ? VISITED_TOWN : t.passed ? 'pale' : null));

function drawnAs<T extends { id: string; name: string }>(places: T[], shapes: Map<string, Ring[][]>, strengthOf: (place: T) => Area['strength']): Area[] {
  return places.flatMap((place) => {
    const polygons = shapes.get(place.id) ?? [];
    return polygons.length === 0 ? [] : [{ id: place.id, name: place.name, polygons, strength: strengthOf(place) }];
  });
}

export const drawable = (shapes: Shapes): Map<string, Ring[][]> => new Map([...shapes].map(([id, rings]) => [id, polygonsOf(rings.map(decoded))]));

/** Land this many degrees apart belongs together: Corsica to France, but not Réunion. */
const TOGETHER = 4;

/** The corners of what to show of the areas: all of them, but far islands only where the owner was. */
export function cornersOf(areas: Area[]): Coordinate[] {
  const visited = areas.filter((a) => a.strength !== null);
  const parts = visited.length === areas.length ? [] : [mainPart(areas.flatMap((a) => a.polygons))];
  return [...parts, ...visited.map((a) => mainPart(a.polygons))].flatMap(cornersOfBox);
}

const cornersOfBox = ({ west, south, east, north }: Box): Coordinate[] => [[west, south], [east, north]];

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
