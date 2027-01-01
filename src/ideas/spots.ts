import { isOnMap } from '../mapPage/addresses.ts';
import type { Spot, SpotChanges, SpotReference } from './api.ts';
import { KIND_KEYS, KINDS, type SpotKind } from './kinds.ts';
import { lengthText } from './near.ts';

export const IDEAS = '/adventures/ideas';

/** The filters of the page, the address they are in, and the words of a spot: without React, so unit-tested. */
export type Show = 'left' | 'been' | 'all';
export type SpotFilters = {
  show: Show;
  country: string | null;
  kind: SpotKind | null;
  /** The id of the spot around which it looks, and how many kilometers far. */
  near: string | null;
  within: Within;
};

/** How far "near" reaches, in kilometers: a detour, a day's ride, the next region. */
export const WITHIN = [25, 50, 100] as const;
export type Within = (typeof WITHIN)[number];
export const USUALLY_WITHIN: Within = 50;

/** In the address in place of a country's code: a spot at sea has none. */
export const NO_COUNTRY = 'none';
const countryOf = (spot: Spot): string => spot.countryCode ?? NO_COUNTRY;

/** The filters in the address; what it says wrong counts as not said. */
export function filtersOf(search: URLSearchParams): SpotFilters {
  const [show, country, kind, near, within] = ['show', 'country', 'kind', 'near', 'within'].map((key) => search.get(key) ?? '');
  return {
    show: show === 'been' || show === 'all' ? show : 'left',
    country: /^([A-Z]{2}|none)$/.test(country) ? country : null,
    kind: KIND_KEYS.find((key) => key.toLowerCase() === kind) ?? null,
    near: near === '' ? null : near,
    within: WITHIN.find((km) => String(km) === within) ?? USUALLY_WITHIN,
  };
}

/** The page with these filters, and with a spot opened over it. */
export function addressOf({ show, country, kind, near, within }: SpotFilters, opened?: string): string {
  const query = new URLSearchParams();
  if (show !== 'left') query.set('show', show);
  if (country !== null) query.set('country', country);
  if (kind !== null) query.set('kind', kind.toLowerCase());
  if (near !== null) {
    query.set('near', near);
    if (within !== USUALLY_WITHIN) query.set('within', String(within));
  }
  if (opened !== undefined) query.set('place', opened);
  return query.size === 0 ? IDEAS : `${IDEAS}?${query}`;
}

/** A spot's own address, for links from elsewhere. */
export const spotPath = (id: string): string => `${IDEAS}?place=${encodeURIComponent(id)}`;

/**
 * How many cards lie over the list, the year or the map, each opened from the one before, by what the browser's history
 * keeps with the address; 0 when the first was opened by a link from elsewhere.
 */
export const cardsIn = (state: { from?: string; cards?: number } | null): number => {
  const from = state?.from ?? '';
  return from === IDEAS || from === '/adventures' || isOnMap(from) ? (state?.cards ?? 1) : 0;
};

export const matching = (spots: Spot[], { show, country, kind }: SpotFilters): Spot[] =>
  spots.filter((s) => (show === 'all' || s.been === (show === 'been')) && (country === null || countryOf(s) === country) && (kind === null || s.kind === kind));

/** What stands together in the list: the starred ones as Someday, then the others by country, those without one last. */
export function groupsOf(spots: Spot[]): { name: string; spots: Spot[] }[] {
  const isDream = (spot: Spot) => spot.isStarred && !spot.been;
  const others = spots.filter((spot) => !isDream(spot));
  const countries = [...new Set(others.map((spot) => spot.countryName))].sort((a, b) => Number(a === null) - Number(b === null) || (a ?? '').localeCompare(b ?? '', 'en'));
  return [{ name: 'Someday', spots: spots.filter(isDream) }, ...countries.map((country) => ({ name: country ?? 'No country', spots: others.filter((spot) => spot.countryName === country) }))].filter((group) => group.spots.length > 0);
}

export type Choice<T> = { value: T; label: string };

/** Those the filters let through, the spot they are looked for around in any case: without it nobody would know near to what. */
export const matchingAround = (around: Spot, others: Spot[], filters: SpotFilters): Spot[] => [around, ...matching(others, filters)];

/** The countries there are with the other filters, by name, and the chosen one in any case. */
export function countryChoices(spots: Spot[], filters: SpotFilters): Choice<string>[] {
  const those = matching(spots, { ...filters, country: null }).map(countryOf);
  const nameOf = (code: string) => (code === NO_COUNTRY ? 'No country' : (spots.find((s) => s.countryCode === code)?.countryName ?? code));
  return [...new Set([...those, ...(filters.country === null ? [] : [filters.country])])]
    .map((code) => ({ value: code, label: `${nameOf(code)} (${those.filter((c) => c === code).length})` }))
    .sort((a, b) => Number(a.value === NO_COUNTRY) - Number(b.value === NO_COUNTRY) || a.label.localeCompare(b.label, 'en'));
}

/** The kinds there are with the other filters, and the chosen one in any case. */
export function kindChoices(spots: Spot[], filters: SpotFilters): Choice<SpotKind>[] {
  const those = matching(spots, { ...filters, kind: null }).map((s) => s.kind);
  return KIND_KEYS.filter((kind) => those.includes(kind) || kind === filters.kind).map((kind) => ({ value: kind, label: `${KINDS[kind].label} (${those.filter((k) => k === kind).length})` }));
}

/** `Waterfall · France`, `Route · France · 34 km` */
export const aboutSpot = ({ kind, countryName, route = null }: Pick<Spot, 'kind' | 'countryName'> & Partial<Pick<Spot, 'route'>>): string =>
  [KINDS[kind].label, countryName, route && lengthText(route)].filter((part) => part !== null).join(' · ');

export const linksText = (n: number): string => (n === 1 ? '1 link' : `${n} links`);

const SITES: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
export const siteName = (site: string): string => SITES[site] ?? site.replace(/^www\./, '');

/** What a reference is called: by its title, else by its site. */
export const referenceLabel = ({ title, site }: SpotReference): string => title?.trim() || siteName(site);

export const googleMapsLink = ({ latitude, longitude }: Pick<Spot, 'latitude' | 'longitude'>): string => `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

/** What the form says otherwise than the spot; null when nothing. */
export function changesOf(spot: Spot, form: { name: string; kind: SpotKind; note: string; removed: string[] }): SpotChanges | null {
  const [name, note] = [form.name.trim(), form.note.trim()];
  const changes: SpotChanges = {
    ...(name !== spot.name && { name }),
    ...(form.kind !== spot.kind && { kind: form.kind }),
    ...(note !== (spot.note ?? '') && { note }),
    ...(form.removed.length > 0 && { removeReferences: form.removed }),
  };
  return Object.keys(changes).length === 0 ? null : changes;
}
