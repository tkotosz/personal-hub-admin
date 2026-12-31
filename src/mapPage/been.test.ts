import { describe, expect, it } from 'vitest';
import type { Country, PlacedTown } from '../explore/api.ts';
import type { Borders } from '../explore/useKept.ts';
import { beenAreas, regionsOf } from './been.ts';

const country = (code: string, dayCount: number): Country => ({
  code, name: code, visited: true, dayCount, activityCount: 0, photoCount: 0, firstDay: null, lastDay: null, mark: null, townCount: null, visitedTownCount: 0, regionCount: null, visitedRegionCount: 0,
});
const town = (id: string, region: string, dayCount: number, visited = true): PlacedTown => ({
  id, name: id, visited, passed: !visited, dayCount, firstDay: null, mark: null, countryCode: 'FR', countryName: 'France', regionId: region, regionName: region,
});
const borders = (...ids: string[]): Borders => new Map(ids.map((id, i) => [id, [[[[i, 0], [i + 1, 0], [i + 1, 1], [i, 0]]]]]));
const names = (level: { areas: { id: string }[] } | undefined) => level?.areas.map((a) => a.id);

describe('where the owner was', () => {
  it('is countries far away, then regions, then towns, each until the next begins', () => {
    const areas = beenAreas([country('FR', 9)], borders('FR'), [town('Mill', 'North', 3), town('Quay', 'South', 1)], borders('North', 'South', 'Mill', 'Quay'));
    expect([names(areas.countries), names(areas.regions), names(areas.towns)]).toEqual([['FR'], ['North', 'South'], ['Mill', 'Quay']]);
    expect(areas.countries?.maxZoom).toBe(areas.regions?.minZoom);
    expect(areas.regions?.maxZoom).toBe(areas.towns?.minZoom);
    expect(areas.towns?.outline).toHaveLength(2);
  });

  it('keeps a country without towns as a whole among the regions', () => {
    const areas = beenAreas([country('FR', 9), country('IS', 2)], borders('FR', 'IS'), [town('Mill', 'North', 3)], borders('North', 'Mill'));
    expect(names(areas.regions)).toEqual(['IS', 'North']);
  });

  it('is only the countries, however close, while the towns are not there', () => {
    expect(beenAreas([country('FR', 9)], borders('FR'), [], undefined)).toEqual({ countries: { areas: [expect.objectContaining({ id: 'FR' })] } });
  });
});

it('counts a region by the towns visited, not by those only passed', () => {
  expect(regionsOf([town('Mill', 'North', 3), town('Quay', 'North', 2), town('Ford', 'North', 8, false), town('Weir', 'South', 1, false)])).toEqual([
    expect.objectContaining({ id: 'North', visited: true, dayCount: 5, visitedTownCount: 2 }),
    expect.objectContaining({ id: 'South', visited: false, dayCount: 0 }),
  ]);
});
