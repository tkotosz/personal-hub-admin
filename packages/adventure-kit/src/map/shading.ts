import { decoded } from './polyline.ts';
import { polygonsOf, type Ring } from './shapes.ts';
import type { Area } from './types.ts';

/** How strong the color of a place is, by the days there or by its towns. */

/** Borders by a country's code or the id of a region or a town, ready to draw. */
export type Borders = Map<string, Ring[][]>;

/** A country or a region. How many towns it has is null where nobody knows. */
type Place = { id: string; name: string; visited: boolean; dayCount: number; townCount: number | null; visitedTownCount: number };
/** What makes the color of a place stronger. */
export type Measure = 'days' | 'towns';

/** One alone has nothing to be compared with: light, so that the map shows through. */
const ALONE = 0.25;

/** Days on a scale where 1 and 10 are as far apart as 10 and 100. */
const daysOf = ({ dayCount }: Place): number => Math.log(1 + dayCount);
const shareOf = ({ townCount, visitedTownCount }: Place): number => (townCount ? visitedTownCount / townCount : 0);

/** The places with their borders: a visited one the stronger the more days, or the more of its towns were visited, next to the one with the most. */
export function shaded(places: Place[], shapes: Borders, by: Measure = 'days'): Area[] {
  const amountOf = by === 'towns' ? shareOf : daysOf;
  // not zero, to divide by
  const most = Math.max(...places.map(amountOf)) || 1;
  return drawnAs(places, shapes, (p) => (!p.visited ? null : places.length === 1 ? ALONE : amountOf(p) / most));
}

/** Strong enough to stand out from one only passed, light enough for the map under it. */
const VISITED_TOWN = 0.65;

/** The towns with their borders: visited, pale where only the border was crossed, and the others without color. */
export const townAreas = (towns: { id: string; name: string; visited: boolean; passed: boolean }[], shapes: Borders): Area[] =>
  drawnAs(towns, shapes, (t) => (t.visited ? VISITED_TOWN : t.passed ? 'pale' : null));

function drawnAs<T extends { id: string; name: string }>(places: T[], shapes: Borders, strengthOf: (place: T) => Area['strength']): Area[] {
  return places.flatMap((place) => {
    const polygons = shapes.get(place.id) ?? [];
    return polygons.length === 0 ? [] : [{ id: place.id, name: place.name, polygons, strength: strengthOf(place) }];
  });
}

/** Borders as the service sends them, encoded, ready to draw. */
export const drawable = (shapes: Map<string, string[]>): Borders => new Map([...shapes].map(([id, rings]) => [id, polygonsOf(rings.map(decoded))]));
