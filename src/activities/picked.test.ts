import { describe, expect, it } from 'vitest';
import { pickedPath } from '../mapPage/addresses.ts';
import { filtersOf, NO_FILTERS } from './filters.ts';
import { addressPicking, pickedIn } from './picked.ts';

const storage = { getItem: () => null, setItem: () => undefined };
const searchOf = (address: string) => new URLSearchParams(address.split('?')[1]);

describe('the picked activities in the address', () => {
  it('stand beside the filters, and both are read back', () => {
    const filters = { ...NO_FILTERS, sports: ['hiking', 'running'], minKm: 9 };
    const address = addressPicking('/map/routes', filters, ['a1', 'b 2'], storage);
    expect(address).toBe('/map/routes?sport=hiking,running&min=9&picked=a1,b%202');
    expect(pickedIn(searchOf(address).get('picked'))).toEqual(['a1', 'b 2']);
    expect(filtersOf(searchOf(address), storage)).toEqual(filters);
  });

  it('are there without a filter, and gone when none is picked', () => {
    expect(addressPicking('/map/routes', NO_FILTERS, ['a1'], storage)).toBe('/map/routes?picked=a1');
    expect(addressPicking('/map/routes', NO_FILTERS, [], storage)).toBe('/map/routes');
    expect(addressPicking('/map/routes', { ...NO_FILTERS, period: 'this-year' }, [], storage)).toBe('/map/routes?period=this-year');
  });

  it('are read from the links of the other views', () => {
    expect(pickedIn(searchOf(pickedPath(['a1', 'a2'])).get('picked'))).toEqual(['a1', 'a2']);
    expect(pickedIn('')).toEqual([]);
    expect(pickedIn(null)).toEqual([]);
  });

  it('are at most a hundred, so the address is not too long for the server', () => {
    const ids = Array.from({ length: 300 }, (_, i) => `01a2cc42-6ec4-74b3-8590-${String(i).padStart(12, '0')}`);
    for (const address of [addressPicking('/map/routes', NO_FILTERS, ids, storage), pickedPath(ids)]) {
      expect(pickedIn(searchOf(address).get('picked'))).toEqual(ids.slice(0, 100));
      expect(address.length).toBeLessThan(8000);
    }
  });
});
