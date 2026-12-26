import { describe, expect, it } from 'vitest';
import { activeFilters, addressWith, distanceScale, filtersOf, frequentPlaces, isFiltered, matching, metersBetween, NO_FILTERS, periodDays, sportsToOffer, toggled, type Filters } from './filters.ts';
import type { Overview } from './overview.ts';

const NOW = new Date(2026, 2, 15, 12); // 15 March 2026, noon
const LAKE = { latitude: 60, longitude: 20 };
const north = (meters: number) => ({ latitude: LAKE.latitude + meters / 111_195, longitude: LAKE.longitude });

let next = 0;
const activity = (given: Partial<Overview> = {}): Overview => ({
  id: `a${++next}`, name: 'Made up', sport: 'cycling', startedAt: NOW.toISOString(), durationSeconds: 3600, distanceMeters: 20_000, elevationGainMeters: null, ends: { start: LAKE, end: LAKE }, ...given,
});
const on = (year: number, month: number, date: number, hour = 12, minute = 0) => activity({ startedAt: new Date(year, month - 1, date, hour, minute).toISOString() });
const left = (activities: Overview[], filters: Partial<Filters>) => matching(activities, { ...NO_FILTERS, ...filters }, NOW).map((a) => activities.indexOf(a));

describe('the period', () => {
  const activities = [on(2026, 3, 15, 0), on(2026, 3, 14, 23, 59), on(2026, 3, 1, 0), on(2026, 2, 28), on(2026, 1, 1, 0), on(2025, 12, 31, 23, 59), on(2024, 6, 1)];

  it.each([
    ['all', [0, 1, 2, 3, 4, 5, 6]],
    ['today', [0]],
    ['yesterday', [1]],
    ['this-month', [0, 1, 2]],
    ['last-month', [3]],
    ['this-year', [0, 1, 2, 3, 4]],
    ['last-year', [5]],
  ] as const)('%s', (period, expected) => expect(left(activities, { period })).toEqual(expected));

  it('is custom with both days in it, and open on a side without a day', () => {
    expect(left(activities, { period: 'custom', from: '2026-02-28', to: '2026-03-14' })).toEqual([1, 2, 3]);
    expect(left(activities, { period: 'custom', from: '2026-03-14' })).toEqual([0, 1]);
    expect(left(activities, { period: 'custom', to: '2025-12-31' })).toEqual([5, 6]);
  });

  it('goes over the turn of the year', () => {
    expect(matching([on(2025, 12, 5), on(2026, 1, 5)], { ...NO_FILTERS, period: 'last-month' }, new Date(2026, 0, 10))).toHaveLength(1);
  });
});

describe('the days of a period', () => {
  it.each([
    [{ period: 'all' }, {}],
    [{ period: 'yesterday' }, { from: '2026-03-14', to: '2026-03-14' }],
    [{ period: 'last-month' }, { from: '2026-02-01', to: '2026-02-28' }],
    [{ period: 'last-year' }, { from: '2025-01-01', to: '2025-12-31' }],
    [{ period: 'custom', from: '2026-03-09' }, { from: '2026-03-09' }],
    [{ period: 'custom', to: '2026-03-29' }, { to: '2026-03-29' }],
  ] as [Partial<Filters>, object][])('%j', (given, days) => expect(periodDays({ ...NO_FILTERS, ...given }, NOW)).toEqual(days));
});

describe('sports, distance and places', () => {
  it('takes any of the picked sports', () => {
    const activities = [activity(), activity({ sport: 'hiking' }), activity({ sport: 'running' })];
    expect(left(activities, { sports: ['hiking', 'running'] })).toEqual([1, 2]);
  });

  it('takes distances from the least to the most, both in it', () => {
    const activities = [9_999, 10_000, 30_000, 30_001].map((distanceMeters) => activity({ distanceMeters }));
    expect(left(activities, { minKm: 10, maxKm: 30 })).toEqual([1, 2]);
    expect(left(activities, { minKm: 30 })).toEqual([2, 3]);
  });

  it('takes starts and ends near a place, and none without positions', () => {
    const activities = [activity({ ends: { start: north(900), end: north(5000) } }), activity({ ends: { start: north(1100), end: LAKE } }), activity({ ends: null })];
    expect(left(activities, { startsNear: { ...LAKE, meters: 1000 } })).toEqual([0]);
    expect(left(activities, { endsNear: { ...LAKE, meters: 1000 } })).toEqual([1]);
    expect(left(activities, { startsNear: { ...LAKE, meters: 1000 }, endsNear: { ...LAKE, meters: 1000 } })).toEqual([]);
  });

  it('measures as the crow flies', () => {
    expect(metersBetween({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(111_195, -2);
    expect(metersBetween(LAKE, LAKE)).toBe(0);
  });
});

describe('what there is to choose from', () => {
  it('offers the sports of the period, the most frequent of all time first, and the picked ones', () => {
    const activities = [on(2026, 3, 1), on(2020, 3, 1), activity({ sport: 'rowing', startedAt: '2020-03-01T10:00:00Z' }), activity({ sport: 'hiking' })];
    expect(sportsToOffer(activities, NO_FILTERS, NOW)).toEqual(['cycling', 'rowing', 'hiking']);
    expect(sportsToOffer(activities, { ...NO_FILTERS, period: 'this-year' }, NOW)).toEqual(['cycling', 'hiking']);
    expect(sportsToOffer(activities, { ...NO_FILTERS, period: 'this-year', sports: ['rowing'] }, NOW)).toEqual(['cycling', 'rowing', 'hiking']);
  });

  it('goes back to all sports when the last one is taken away', () => {
    expect(toggled(null, 'hiking')).toEqual(['hiking']);
    expect(toggled(['hiking'], 'rowing')).toEqual(['hiking', 'rowing']);
    expect(toggled(['hiking'], 'hiking')).toBeNull();
  });

  it('has whole kilometers around the distances of the period and sports, whatever distance is picked', () => {
    const activities = [activity({ distanceMeters: 4_700 }), activity({ distanceMeters: 81_200 }), activity({ sport: 'hiking', distanceMeters: 300_000 })];
    expect(distanceScale(activities, { ...NO_FILTERS, sports: ['cycling'], minKm: 50 }, NOW)).toEqual({ min: 4, max: 82 });
    expect(distanceScale([], NO_FILTERS, NOW)).toBeNull();
    expect(distanceScale([activity({ distanceMeters: 5000 })], NO_FILTERS, NOW)).toBeNull();
  });

  it('finds the places most start at, the busiest first', () => {
    const at = (meters: number) => activity({ ends: { start: north(meters), end: LAKE } });
    const places = frequentPlaces([at(9000), at(0), at(100), at(200), at(9100), at(50_000), activity({ ends: null })], 'start');
    expect(places.map((p) => p.count)).toEqual([3, 2, 1]);
    expect(metersBetween(places[0], north(100))).toBeLessThan(1);
    expect(frequentPlaces([at(0), at(9000), at(50_000)], 'start', 2)).toHaveLength(2);
    expect(frequentPlaces([at(0), at(9000)], 'end')[0].count).toBe(2);
  });
});

describe('the address', () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  };
  const query = (address: string) => new URLSearchParams(address.split('?')[1]);

  it.each<Partial<Filters>>([
    {},
    { period: 'last-year', sports: ['cycling', 'trail_running'] },
    { period: 'custom', from: '2026-01-02', to: '2026-02-03', minKm: 5.5, maxKm: 80 },
    { period: 'custom', to: '2026-02-03' },
    { startsNear: { ...LAKE, meters: 1500 }, endsNear: { ...north(3000), meters: 400 } },
    { endsNear: { ...LAKE, meters: 1500 } },
  ])('gives back what was put in: %j', (given) => {
    const tab = storage();
    const filters = { ...NO_FILTERS, ...given };
    expect(filtersOf(query(addressWith('/activities', filters, tab)), tab)).toEqual(filters);
  });

  it('is plain without filters, and never holds a place', () => {
    expect(addressWith('/activities', NO_FILTERS, storage())).toBe('/activities');
    expect(addressWith('/activities/map', { ...NO_FILTERS, sports: ['cycling', 'hiking'], startsNear: { ...LAKE, meters: 1000 } }, storage())).toBe('/activities/map?sport=cycling,hiking&near=start');
  });

  it('has only the filters of the page', () => {
    const address = query('?source=photos&period=this-year&sport=hiking&min=5');
    expect(filtersOf(address, storage())).toEqual({ ...NO_FILTERS, period: 'this-year', sports: ['hiking'], minKm: 5 });
    expect(filtersOf(address, storage(), ['source', 'period'])).toEqual({ ...NO_FILTERS, source: 'photos', period: 'this-year' });
    expect(filtersOf(query('?source=dreams'), storage(), ['source'])).toEqual(NO_FILTERS);
    expect(addressWith('/explore/FR', { ...NO_FILTERS, source: 'photos', period: 'this-year' }, storage())).toBe('/explore/FR?source=photos&period=this-year');
  });

  it('takes the day of a widget, and leaves out what it does not understand', () => {
    expect(filtersOf(query('?from=2026-03-09'), storage())).toEqual({ ...NO_FILTERS, period: 'custom', from: '2026-03-09' });
    expect(filtersOf(query('?period=someday&from=soon&min=-3&max=far&near=start,moon&sport='), storage())).toEqual(NO_FILTERS);
  });
});

describe('in words', () => {
  it('names each filter that is on, and takes just that one off', () => {
    const filters: Filters = { ...NO_FILTERS, period: 'this-year', sports: ['hiking', 'trail_running'], minKm: 10, startsNear: { ...LAKE, meters: 1500 } };
    const active = activeFilters(filters);
    expect(active.map((f) => f.label)).toEqual(['This year', 'Hiking', 'Trail running', 'from 10 km', 'starts within 1.5 km']);
    expect(active[1].without).toEqual({ ...filters, sports: ['trail_running'] });
    expect(active[3].without).toEqual({ ...filters, minKm: null });
    expect(isFiltered(filters)).toBe(true);
    expect(isFiltered({ ...NO_FILTERS, period: 'custom' })).toBe(false);
  });

  it('writes the days of a custom period', () => {
    const label = (from: string | null, to: string | null) => activeFilters({ ...NO_FILTERS, period: 'custom', from, to })[0].label;
    expect(label('2026-03-09', null)).toBe('since 9 Mar 2026');
    expect(label(null, '2026-03-09')).toBe('until 9 Mar 2026');
    expect(label('2026-03-09', '2026-03-09')).toBe('9 Mar 2026');
    expect(label('2026-03-01', '2026-03-09')).toBe('1 Mar 2026 to 9 Mar 2026');
  });
});
