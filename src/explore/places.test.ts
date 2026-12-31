import { describe, expect, it } from 'vitest';
import { encoded } from '../../mock/polyline.ts';
import { NO_FILTERS } from '../activities/filters.ts';
import { count } from '../ui/format.ts';
import { filterInput, type Town } from './api.ts';
import {
  areaPath, cornersOf, dayText, drawable, inOrder, levelOf, mainPart, markText, movedTown, newPerYear, perCountry, regionPath, regionsText, shaded, toAdd, townAreas, townChoiceOf, townPath,
  townsAddress, townsText, whereText,
} from './places.ts';
import type { Ring } from './shapes.ts';

const square = (west: number, south: number, size: number): Ring => [[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]];
const place = (id: string, dayCount: number, visited = dayCount > 0) => ({ id, name: id, visited, dayCount, townCount: null, visitedTownCount: 0 });
const town = (name: string, dayCount: number, firstDay: string | null, more: Partial<Town> = {}): Town => ({ id: name, name, visited: true, passed: false, dayCount, firstDay, mark: null, ...more });

describe('the addresses', () => {
  it('lead to the world, a country, a region, the towns and one of them', () => {
    expect(levelOf('/map/places')).toEqual({ at: 'world' });
    expect(levelOf('/map/places/FR')).toEqual({ at: 'country', code: 'FR' });
    expect(levelOf('/map/places/FR/123')).toEqual({ at: 'region', id: 'relation/123' });
    expect(levelOf('/map/places/IS/IS')).toEqual({ at: 'region', id: 'IS' });
    expect(levelOf('/map/places/towns')).toEqual({ at: 'towns' });
    expect(levelOf('/map/places/towns/123')).toEqual({ at: 'town', id: 'relation/123' });
  });

  it.each(['/map/places/fr', '/map/places/FRA', '/map/places/FR/JP', '/map/places/FR/relation/1', '/map/placesque', '/map/places/towns/FR', '/map/places/town'])('are no others: %s', (path) => expect(levelOf(path)).toBeNull());

  it('have only the number of a region or a town', () => {
    expect(regionPath('FR', 'relation/123')).toBe('/map/places/FR/123');
    expect(regionPath('IS', 'IS')).toBe('/map/places/IS/IS');
    expect(townPath('relation/123')).toBe('/map/places/towns/123');
  });

  it('are those of the areas on the map of the world', () => {
    const towns = [{ regionId: 'relation/7', countryCode: 'FR' }, { regionId: 'IS', countryCode: 'IS' }];
    expect(areaPath('countries', 'FR', towns)).toBe('/map/places/FR');
    expect(areaPath('regions', 'relation/7', towns)).toBe('/map/places/FR/7');
    expect(areaPath('regions', 'IS', towns), 'a country without regions is its own one').toBe('/map/places/IS/IS');
    expect(areaPath('regions', 'JP', towns), 'a country without towns is there as a whole').toBe('/map/places/JP');
    expect(areaPath('towns', 'relation/9', towns)).toBe('/map/places/towns/9');
  });

  it('say the order and the year of the towns after the filters', () => {
    const lastYear = { ...NO_FILTERS, period: 'last-year' as const };
    expect(townsAddress(NO_FILTERS)).toBe('/map/places/towns');
    expect(townsAddress(NO_FILTERS, { order: 'name', year: 2024 })).toBe('/map/places/towns?order=name&year=2024');
    expect(townsAddress({ ...NO_FILTERS, source: 'photos' }, { order: 'days', year: null })).toBe('/map/places/towns?source=photos&order=days');
    expect(townsAddress(lastYear, { order: 'newest', year: 2024 }), 'a period has years of its own').toBe('/map/places/towns?period=last-year');
    expect(townChoiceOf(new URLSearchParams('order=name&year=2024'), NO_FILTERS)).toEqual({ order: 'name', year: 2024 });
    expect(townChoiceOf(new URLSearchParams('order=best&year=24'), NO_FILTERS)).toEqual({ order: 'newest', year: null });
    expect(townChoiceOf(new URLSearchParams('year=2024'), lastYear).year).toBeNull();
  });

  it.each([
    ['', '/map/places/towns'],
    ['town=relation/123', '/map/places/towns/123'],
    ['town=relation%2F123', '/map/places/towns/123'],
    ['town=nowhere', '/map/places/towns'],
    ['order=visits&year=2024', '/map/places/towns?order=days&year=2024'],
  ])('of the towns from before, /towns?%s', (query, now) => {
    expect(movedTown(new URLSearchParams(query))).toBe(now);
  });
});

describe('the filters for the service', () => {
  it('are only those that are on', () => {
    const now = new Date(2026, 2, 15);
    expect(filterInput(NO_FILTERS, now)).toEqual({});
    expect(filterInput({ ...NO_FILTERS, source: 'activities', sports: ['hiking'], period: 'last-year' }, now)).toEqual({ source: 'ACTIVITIES', sports: ['hiking'], from: '2025-01-01', to: '2025-12-31' });
  });
});

describe('in words', () => {
  it('counts regions and writes days', () => {
    expect(regionsText(5, 20)).toBe('5 of 20 regions');
    expect(regionsText(1, 1)).toBe('1 of 1 region');
    expect(dayText('2026-05-01')).toBe('1 May 2026');
  });

  it('counts towns where they are known', () => {
    expect(townsText({ townCount: 3155, visitedTownCount: 283 })).toBe(`283 of ${count(3155)} towns`);
    expect(townsText({ townCount: 0, visitedTownCount: 0 })).toBeNull();
    expect(townsText({ townCount: null, visitedTownCount: 0 })).toBeNull();
  });

  it('says where a town is', () => {
    expect(whereText({ regionName: 'Val-Cuivre', countryName: 'France' })).toBe('Val-Cuivre · France');
    expect(whereText({ regionName: 'Iceland', countryName: 'Iceland' })).toBe('Iceland');
  });

  it('says of a mark what the numbers do not', () => {
    expect(markText({ visited: true, firstDay: '2026-05-01', mark: { been: true, year: 2010 } })).toBeNull();
    expect(markText({ visited: true, firstDay: null, mark: { been: true, year: 2010 } })).toBe('only marked by you, 2010');
    expect(markText({ visited: true, firstDay: null, mark: null })).toBe('only marked by you');
    expect(markText({ visited: false, firstDay: null, mark: { been: false, year: null } })).toBe('you said you were not here');
    expect(markText({ visited: false, firstDay: null, mark: null })).toBeNull();
  });

  it('finds a country to add without its accents, not one visited already', () => {
    const countries = ['Peru', "Côte d'Ivoire", 'Mont Perdu', 'Perugia'].map((name) => ({ code: name, name, visited: name === 'Perugia', mark: null }));
    expect(toAdd(countries, ' COTE').map((c) => c.name)).toEqual(["Côte d'Ivoire"]);
    expect(toAdd(countries, 'per').map((c) => c.name)).toEqual(['Peru', 'Mont Perdu']);
    expect(toAdd(countries, '')).toHaveLength(3);
  });
});

describe('the towns', () => {
  const towns = [town('Zelk', 3, '2024-05-01'), town('Ábrán', 1, '2026-02-01'), town('Marked', 0, null), town('Bod', 3, '2026-01-10')];
  const names = (those: Town[]) => those.map((t) => t.name);

  it('are ordered by the first day, the days or the name', () => {
    expect(names(inOrder(towns, 'newest'))).toEqual(['Ábrán', 'Bod', 'Zelk', 'Marked']);
    expect(names(inOrder(towns, 'days'))).toEqual(['Bod', 'Zelk', 'Ábrán', 'Marked']);
    expect(names(inOrder(towns, 'name'))).toEqual(['Ábrán', 'Bod', 'Marked', 'Zelk']);
  });

  it('are counted by the year they were new in, and by their country', () => {
    expect(newPerYear(towns)).toEqual([{ year: 2026, count: 2 }, { year: 2024, count: 1 }]);
    expect(perCountry(['Japan', 'France', 'France'].map((countryName) => ({ countryName })))).toBe('2 in France, 1 in Japan');
    expect(perCountry([{ countryName: 'France' }])).toBeNull();
  });

  it('are filled when visited, pale when passed, and have only their border otherwise', () => {
    const shapes = new Map(['been', 'passed', 'never'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const areas = townAreas([town('been', 1, '2026-01-01'), town('passed', 1, '2026-01-01', { visited: false, passed: true }), town('never', 0, null, { visited: false }), town('no shape', 1, '2026-01-01')], shapes);
    expect(areas.map((a) => a.strength)).toEqual([expect.any(Number), 'pale', null]);
  });
});

describe('the map', () => {
  it('decodes borders, a ring in another as a hole', () => {
    const rings = [square(4, 44, 1), square(3, 43, 5)];
    const lines = rings.map((ring) => encoded(ring.map(([longitude, latitude]) => ({ latitude, longitude }))));
    expect(drawable(new Map([['relation/1', lines]])).get('relation/1')).toEqual([[rings[1], rings[0]]]);
  });

  it('colors stronger with more days, a mark alone the lightest, and leaves the others without', () => {
    const shapes = new Map(['a', 'b', 'c', 'd'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const areas = shaded([place('a', 100), place('b', 9), place('c', 0, true), place('d', 0), place('no shape', 5)], shapes);
    expect(areas.map((a) => a.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(areas[0].strength).toBe(1);
    expect(areas[1].strength).toBeCloseTo(0.5);
    expect(areas[2].strength).toBe(0);
    expect(areas[3].strength).toBeNull();
  });

  it('colors by the share of the towns visited, a region without any the lightest', () => {
    const shapes = new Map(['a', 'b', 'c', 'd', 'e'].map((id, i) => [id, [[square(i, 0, 1)]]]));
    const region = (id: string, visitedTownCount: number, townCount: number, dayCount: number) => ({ ...place(id, dayCount), visitedTownCount, townCount });
    const areas = shaded([region('a', 10, 20, 1), region('b', 25, 100, 90), region('c', 0, 50, 4), region('d', 0, 50, 0), region('e', 0, 0, 2)], shapes, 'towns');
    expect(areas.map((a) => a.strength)).toEqual([1, 0.5, 0, null, 0]);
  });

  it('shows the land that belongs together, and a far island only where the owner was', () => {
    const [mainland, near, far] = [[square(0, 40, 8)], [square(10, 42, 1)], [square(55, -21, 1)]];
    expect(mainPart([far, mainland, near])).toEqual({ west: 0, south: 40, east: 11, north: 48 });
    // one that lies between two brings them together
    expect(mainPart([[square(0, 0, 1)], [square(8, 0, 1)], [square(4, 0, 1)]])).toEqual({ west: 0, south: 0, east: 9, north: 1 });

    const corners = (daysFar: number) => cornersOf(shaded([place('land', 3), place('empty', 0), place('island', daysFar)], new Map([['land', [mainland]], ['empty', [near]], ['island', [far]]])));
    expect(Math.max(...corners(0).map(([longitude]) => longitude))).toBe(11);
    expect(Math.max(...corners(1).map(([longitude]) => longitude))).toBe(56);
  });
});
