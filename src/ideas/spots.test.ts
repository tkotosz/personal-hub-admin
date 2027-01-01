import { describe, expect, it } from 'vitest';
import type { Spot, SpotReference } from './api.ts';
import { aboutSpot, addressOf, cardsIn, changesOf, countryChoices, filtersOf, googleMapsLink, groupsOf, kindChoices, linksText, matching, matchingAround, referenceLabel, siteName } from './spots.ts';

const reference = (more: Partial<SpotReference> = {}): SpotReference => ({ id: 'r1', url: 'https://www.youtube.com/watch?v=made-up', title: 'A walk', site: 'youtube', addedAt: '2026-12-01T10:00:00Z', ...more });
const spot = (id: string, more: Partial<Spot> = {}): Spot => ({
  id, name: id, kind: 'WATERFALL', latitude: 45.5, longitude: -5.25, countryCode: 'FR', countryName: 'France', note: null, been: false, isStarred: false, references: [], route: null, savedAt: '2026-12-01T10:00:00Z', ...more,
});
const SPOTS = [
  spot('falls'),
  spot('gorge', { kind: 'GORGE' }),
  spot('pool', { countryCode: 'IS', countryName: 'Iceland', kind: 'WATER', been: true }),
  spot('reef', { countryCode: null, countryName: null, kind: 'ACTIVITY' }),
  spot('cave', { countryCode: 'NZ', countryName: 'New Zealand', kind: 'CAVE' }),
];
const LEFT = { show: 'left', country: null, kind: null, near: null, within: 50 } as const;
const ids = (spots: Spot[]) => spots.map((s) => s.id);
const filters = (query: string) => filtersOf(new URLSearchParams(query));

describe('the filters', () => {
  it('are read from the address and written to it', () => {
    expect(filters('')).toEqual(LEFT);
    for (const query of ['show=been', 'show=all&country=FR&kind=waterfall', 'country=none', 'kind=route&near=falls&within=100', 'near=falls']) expect(addressOf(filters(query))).toBe(`/adventures/ideas?${query}`);
    expect(addressOf(LEFT)).toBe('/adventures/ideas');
    expect(addressOf({ ...LEFT, country: 'FR' }, 'falls')).toBe('/adventures/ideas?country=FR&place=falls');
  });

  it('leave out what the address says wrong', () => {
    expect(filters('show=never&country=France&kind=volcano&near=&within=7')).toEqual(LEFT);
  });

  it('let through what is left, been or all, of a country and a kind', () => {
    expect(ids(matching(SPOTS, LEFT))).toEqual(['falls', 'gorge', 'reef', 'cave']);
    expect(ids(matching(SPOTS, { ...LEFT, show: 'been' }))).toEqual(['pool']);
    expect(matching(SPOTS, { ...LEFT, show: 'all' })).toHaveLength(5);
    expect(ids(matching(SPOTS, { ...LEFT, country: 'FR', kind: 'GORGE' }))).toEqual(['gorge']);
    expect(ids(matching(SPOTS, { ...LEFT, country: 'none' }))).toEqual(['reef']);
  });

  it('leave the starred ones on top, and the others by country, those without one last', () => {
    const spots = [SPOTS[4], ...SPOTS, spot('bay', { countryCode: 'JP', countryName: 'Japan', isStarred: true }), spot('mill', { isStarred: true, been: true })];
    expect(groupsOf(spots).map((group) => [group.name, ...ids(group.spots)])).toEqual([['Someday', 'bay'], ['France', 'falls', 'gorge', 'mill'], ['Iceland', 'pool'], ['New Zealand', 'cave', 'cave'], ['No country', 'reef']]);
    expect(groupsOf([])).toEqual([]);
  });

  it('never take away the spot it looks around', () => {
    expect(ids(matchingAround(SPOTS[2], [SPOTS[1], SPOTS[0]], { ...LEFT, near: 'pool' }))).toEqual(['pool', 'gorge', 'falls']);
    expect(ids(matchingAround(SPOTS[2], [SPOTS[1], SPOTS[0]], { ...LEFT, near: 'pool', kind: 'GORGE' }))).toEqual(['pool', 'gorge']);
  });

  it('offer the countries there are, by name, those without one last', () => {
    expect(countryChoices(SPOTS, LEFT).map((c) => c.label)).toEqual(['France (2)', 'New Zealand (1)', 'No country (1)']);
    expect(countryChoices(SPOTS, { ...LEFT, kind: 'GORGE' }).map((c) => c.label)).toEqual(['France (1)']);
  });

  it('keep offering what is chosen when nothing is left of it', () => {
    expect(countryChoices(SPOTS, { ...LEFT, country: 'IS' })).toContainEqual({ value: 'IS', label: 'Iceland (0)' });
    expect(kindChoices(SPOTS, { ...LEFT, kind: 'WATER' }).map((c) => c.label)).toEqual(['Waterfall (1)', 'Lake, river, sea (0)', 'Gorge (1)', 'Cave (1)', 'Something to do (1)']);
  });
});

describe('the words', () => {
  it('say what a spot is', () => {
    expect(aboutSpot(SPOTS[0])).toBe('Waterfall · France');
    expect(aboutSpot(SPOTS[3])).toBe('Something to do');
    expect(aboutSpot(spot('ride', { kind: 'ROUTE', route: { isExact: true, meters: 34_200, lines: [] } }))).toBe('Route · France · 34 km');
    expect([1, 2].map(linksText)).toEqual(['1 link', '2 links']);
    expect(googleMapsLink(SPOTS[0])).toBe('https://www.google.com/maps/search/?api=1&query=45.5,-5.25');
  });

  it('call a reference by its title, else by its site', () => {
    expect(referenceLabel(reference())).toBe('A walk');
    expect(referenceLabel(reference({ title: ' ' }))).toBe('YouTube');
    expect(referenceLabel(reference({ title: null, site: 'tiktok' }))).toBe('TikTok');
    expect(siteName('www.example.com')).toBe('example.com');
  });
});

describe('the changes', () => {
  const form = { name: 'falls', kind: 'WATERFALL', note: '', removed: [] as string[] } as const;
  it('are only what differs', () => {
    expect(changesOf(SPOTS[0], { ...form, name: ' falls ', removed: [] })).toBeNull();
    expect(changesOf(SPOTS[0], { name: 'Falls', kind: 'WATER', note: 'Go early.', removed: ['r1'] })).toEqual({ name: 'Falls', kind: 'WATER', note: 'Go early.', removeReferences: ['r1'] });
  });
  it('take a note away with an empty text', () => {
    expect(changesOf(spot('falls', { note: 'Old' }), { ...form, removed: [] })).toEqual({ note: '' });
  });
});

describe('the cards over the list', () => {
  it('are counted from the list, the year or the map, where the first was opened', () => {
    expect(cardsIn({ from: '/adventures/ideas' })).toBe(1);
    expect(cardsIn({ from: '/map' })).toBe(1);
    expect(cardsIn({ from: '/map/routes' })).toBe(1);
    expect(cardsIn({ from: '/adventures' })).toBe(1);
    expect(cardsIn({ from: '/adventures/ideas', cards: 3 })).toBe(3);
  });

  it('are none when the first was opened from elsewhere', () => {
    expect(cardsIn(null)).toBe(0);
    expect(cardsIn({})).toBe(0);
    expect(cardsIn({ from: '/search' })).toBe(0);
    expect(cardsIn({ from: '/adventures/ideas', cards: 0 }), 'and another from it').toBe(0);
  });
});
