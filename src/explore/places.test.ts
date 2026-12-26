import { describe, expect, it } from 'vitest';
import { encoded } from '../../mock/polyline.ts';
import { NO_FILTERS } from '../activities/filters.ts';
import type { Ring } from '../towns/api.ts';
import { filterInput } from './api.ts';
import { dayText, drawable, levelOf, mainPart, markText, regionPath, regionsText, shaded, toAdd, viewOf } from './places.ts';

const square = (west: number, south: number, size: number): Ring => [[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]];
const place = (id: string, dayCount: number, visited = dayCount > 0) => ({ id, name: id, visited, dayCount });

describe('the addresses', () => {
  it('lead to the world, a country and a region', () => {
    expect(levelOf('/explore')).toEqual({ at: 'world' });
    expect(levelOf('/explore/FR')).toEqual({ at: 'country', code: 'FR' });
    expect(levelOf('/explore/FR/123')).toEqual({ at: 'region', id: 'relation/123' });
    expect(levelOf('/explore/IS/IS')).toEqual({ at: 'region', id: 'IS' });
  });

  it.each(['/explore/fr', '/explore/FRA', '/explore/FR/JP', '/explore/FR/relation/1', '/explorers'])('are no others: %s', (path) => expect(levelOf(path)).toBeNull());

  it('have only the number of a region', () => {
    expect(regionPath('FR', 'relation/123')).toBe('/explore/FR/123');
    expect(regionPath('IS', 'IS')).toBe('/explore/IS/IS');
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

  it('shows the land that belongs together, and a far island only where the owner was', () => {
    const [mainland, near, far] = [[square(0, 40, 8)], [square(10, 42, 1)], [square(55, -21, 1)]];
    expect(mainPart([far, mainland, near])).toEqual({ west: 0, south: 40, east: 11, north: 48 });
    // one that lies between two brings them together
    expect(mainPart([[square(0, 0, 1)], [square(8, 0, 1)], [square(4, 0, 1)]])).toEqual({ west: 0, south: 0, east: 9, north: 1 });

    const corners = (daysFar: number) => viewOf(shaded([place('land', 3), place('empty', 0), place('island', daysFar)], new Map([['land', [mainland]], ['empty', [near]], ['island', [far]]]))).corners;
    expect(Math.max(...corners(0).map(([longitude]) => longitude))).toBe(11);
    expect(Math.max(...corners(1).map(([longitude]) => longitude))).toBe(56);
  });
});
