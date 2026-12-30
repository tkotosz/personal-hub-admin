import type { Spot, SpotChanges, SpotReference } from './api.ts';
import { KIND_KEYS, KINDS, type SpotKind } from './kinds.ts';

/** The filters of the page, the address they are in, and the words of a spot: without React, so unit-tested. */
export type Show = 'left' | 'been' | 'all';
export type SpotFilters = { show: Show; country: string | null; kind: SpotKind | null };

/** In the address in place of a country's code: a spot at sea has none. */
export const NO_COUNTRY = 'none';
const countryOf = (spot: Spot): string => spot.countryCode ?? NO_COUNTRY;

/** The filters in the address; what it says wrong counts as not said. */
export function filtersOf(search: URLSearchParams): SpotFilters {
  const [show, country, kind] = ['show', 'country', 'kind'].map((key) => search.get(key) ?? '');
  return {
    show: show === 'been' || show === 'all' ? show : 'left',
    country: /^([A-Z]{2}|none)$/.test(country) ? country : null,
    kind: KIND_KEYS.find((key) => key.toLowerCase() === kind) ?? null,
  };
}

/** The page with these filters, and with a spot opened over it. */
export function addressOf({ show, country, kind }: SpotFilters, opened?: string): string {
  const query = new URLSearchParams();
  if (show !== 'left') query.set('show', show);
  if (country !== null) query.set('country', country);
  if (kind !== null) query.set('kind', kind.toLowerCase());
  if (opened !== undefined) query.set('place', opened);
  return query.size === 0 ? '/places' : `/places?${query}`;
}

/** A spot's own address, for links from elsewhere. */
export const spotPath = (id: string): string => `/places?place=${encodeURIComponent(id)}`;

export const matching = (spots: Spot[], { show, country, kind }: SpotFilters): Spot[] =>
  spots.filter((s) => (show === 'all' || s.been === (show === 'been')) && (country === null || countryOf(s) === country) && (kind === null || s.kind === kind));

export type Choice<T> = { value: T; label: string };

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

/** `Waterfall · France` */
export const aboutSpot = ({ kind, countryName }: Pick<Spot, 'kind' | 'countryName'>): string => [KINDS[kind].label, countryName].filter((part) => part !== null).join(' · ');

export const linksText = (n: number): string => (n === 1 ? '1 link' : `${n} links`);

const SITES: Record<string, string> = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };
export const siteName = (site: string): string => SITES[site] ?? site.replace(/^www\./, '');

/** What a reference is called: by its title, else by its site. */
export const referenceLabel = ({ title, site }: SpotReference): string => title?.trim() || siteName(site);

/** The address when it is one of the web, so that nothing else (`javascript:`) ever becomes a link. */
export const webAddress = (url: string): string | null => (URL.canParse(url) && /^https?:$/.test(new URL(url).protocol) ? url : null);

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
