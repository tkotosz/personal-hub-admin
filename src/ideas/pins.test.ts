import { describe, expect, it } from 'vitest';
import type { Spot } from './api.ts';
import { focusOn, pinsOf } from './pins.ts';

const spot = (id: string, more: Partial<Spot> = {}): Spot => ({
  id, name: id, kind: 'WATERFALL', latitude: 45.5, longitude: -5.25, countryCode: 'FR', countryName: 'France', note: null, been: false, isStarred: false, references: [], route: null, savedAt: '2026-12-01T10:00:00Z', ...more,
});
/** Two lines with a gap between them, the first one from the spot itself. */
const ride = spot('ride', { kind: 'ROUTE', latitude: 38.5, longitude: -120.2, route: { isExact: true, meters: 700_000, lines: ['_p~iF~ps|U_ulLnnqC', '_mqNvxq`@'] } });

describe('spots on the map', () => {
  it('are pins, only a ring once the owner was there, with their lines', () => {
    const [falls, road] = pinsOf([spot('falls', { been: true }), ride]);
    expect(falls).toMatchObject({ id: 'falls', latitude: 45.5, longitude: -5.25, isDone: true, route: null });
    expect(road).toMatchObject({ isDone: false, route: { isExact: true, lines: [[[-120.2, 38.5], [-120.95, 40.7]], [[-5.503, 2.552]]] } });
  });

  it('are where the map goes, with the whole of their routes', () => {
    expect(focusOn('one', [spot('falls'), ride])).toEqual({ key: 'one', maxZoom: 10, points: [[-5.25, 45.5], [-120.2, 38.5], [-120.2, 38.5], [-120.95, 40.7], [-5.503, 2.552]] });
    expect(focusOn('none', [])).toBeNull();
  });
});
