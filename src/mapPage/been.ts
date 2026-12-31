import type { Country, PlacedTown } from '../explore/api.ts';
import { shaded, townAreas } from '../explore/places.ts';
import type { Borders } from '../explore/useKept.ts';
import type { OnMap } from '../map/types.ts';

/** From how close countries turn into regions, and regions into towns. */
const [REGIONS_FROM, TOWNS_FROM] = [5.1, 8.3];

/**
 * Where the owner was, finer the closer the map is: countries, then the regions of the towns they were in or passed, then those
 * towns. A country without such a town stays as a whole. Without the towns' borders there are only countries.
 */
export function beenAreas(countries: Country[], countryBorders: Borders, towns: PlacedTown[], townBorders: Borders | undefined): NonNullable<OnMap['areas']> {
  const world = shaded(countries.map((c) => ({ ...c, id: c.code })), countryBorders);
  if (townBorders === undefined || towns.length === 0) return { countries: { areas: world } };
  const withTowns = new Set(towns.map((t) => t.countryCode));
  const regions = regionsOf(towns);
  return {
    countries: { areas: world, maxZoom: REGIONS_FROM },
    regions: { areas: [...world.filter((c) => !withTowns.has(c.id)), ...shaded(regions, townBorders)], minZoom: REGIONS_FROM, maxZoom: TOWNS_FROM },
    towns: { areas: townAreas(towns, townBorders), outline: regions.flatMap((r) => (townBorders.get(r.id) ?? []).flat()), minZoom: TOWNS_FROM },
  };
}

type Region = { id: string; name: string; countryCode: string; visited: boolean; dayCount: number; townCount: null; visitedTownCount: number };

/** The regions the towns are in. One where only a border was crossed is there without color; `dayCount` adds up its towns'. */
export function regionsOf(towns: PlacedTown[]): Region[] {
  const regions = new Map<string, Region>();
  for (const t of towns) {
    const known = regions.get(t.regionId) ?? { id: t.regionId, name: t.regionName, countryCode: t.countryCode, visited: false, dayCount: 0, townCount: null, visitedTownCount: 0 };
    regions.set(t.regionId, !t.visited ? known : { ...known, visited: true, dayCount: known.dayCount + t.dayCount, visitedTownCount: known.visitedTownCount + 1 });
  }
  return [...regions.values()];
}
