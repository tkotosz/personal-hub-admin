import { day, sportName } from '@tkotosz/adventure-kit/words';
import type { Overview, Point } from './overview.ts';

/**
 * The filters of the activities, as in Wornways: which period, sports, distance, and near which place
 * they start and end. They work on activities already loaded, so a change shows at once. Explore has some
 * of them (`has`), and lets its service filter.
 */
export type Period = 'all' | 'today' | 'yesterday' | 'this-month' | 'last-month' | 'this-year' | 'last-year' | 'custom';

export const PERIODS: { value: Period; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'this-year', label: 'This year' },
  { value: 'last-year', label: 'Last year' },
  { value: 'custom', label: 'Custom' },
];

/** What says that the owner was somewhere (Explore). */
export type Source = 'activities' | 'photos';

export const SOURCES: { value: Source | null; label: string }[] = [
  { value: null, label: 'Everything' },
  { value: 'activities', label: 'Activities' },
  { value: 'photos', label: 'Photos' },
];

/** The filters a page can have, and those of the activities' pages. */
export type FilterKind = 'source' | 'period' | 'sports' | 'distance' | 'places';
export const ACTIVITY_FILTERS: readonly FilterKind[] = ['period', 'sports', 'distance', 'places'];

/** A place and how close to it counts as near. */
export type Near = Point & { meters: number };

export type Filters = {
  /** Null is both. */
  source: Source | null;
  period: Period;
  /** The custom period's first and last day (YYYY-MM-DD), both in it; null: open on that side. */
  from: string | null;
  to: string | null;
  /** Null is all of them; never empty. */
  sports: string[] | null;
  minKm: number | null;
  maxKm: number | null;
  startsNear: Near | null;
  endsNear: Near | null;
};

export const NO_FILTERS: Filters = { source: null, period: 'all', from: null, to: null, sports: null, minKm: null, maxKm: null, startsNear: null, endsNear: null };

export const isFiltered = (filters: Filters): boolean => activeFilters(filters).length > 0;

/** Rides and runs in a game: their track is on the game's road, not where the owner was. */
export const isVirtual = (sport: string): boolean => sport.startsWith('virtual_');

// ---- which activities ----

/** The moments a period begins (in it) and ends (not in it), in the browser's time zone; infinite where it is open. */
export function periodRange({ period, from, to }: Pick<Filters, 'period' | 'from' | 'to'>, now: Date): { from: number; to: number } {
  const [year, month, date] = [now.getFullYear(), now.getMonth(), now.getDate()];
  const between = (start: Date, end: Date) => ({ from: start.getTime(), to: end.getTime() });
  switch (period) {
    case 'all':
      return { from: -Infinity, to: Infinity };
    case 'today':
      return between(new Date(year, month, date), new Date(year, month, date + 1));
    case 'yesterday':
      return between(new Date(year, month, date - 1), new Date(year, month, date));
    case 'this-month':
      return between(new Date(year, month, 1), new Date(year, month + 1, 1));
    case 'last-month':
      return between(new Date(year, month - 1, 1), new Date(year, month, 1));
    case 'this-year':
      return between(new Date(year, 0, 1), new Date(year + 1, 0, 1));
    case 'last-year':
      return between(new Date(year - 1, 0, 1), new Date(year, 0, 1));
    case 'custom':
      return { from: from === null ? -Infinity : midnight(from, 0), to: to === null ? Infinity : midnight(to, 1) };
  }
}

function midnight(isoDay: string, daysLater: number): number {
  const [year, month, date] = isoDay.split('-').map(Number);
  return new Date(year, month - 1, date + daysLater).getTime();
}

/** The first and the last day of a period (YYYY-MM-DD), both in it; left out where it is open. */
export function periodDays(filters: Pick<Filters, 'period' | 'from' | 'to'>, now: Date): { from?: string; to?: string } {
  const { from, to } = periodRange(filters, now);
  return { ...(from > -Infinity && { from: day(new Date(from)) }), ...(to < Infinity && { to: day(new Date(to - 1)) }) };
}

/** The activities every filter lets through, in the order given. */
export function matching(activities: Overview[], filters: Filters, now: Date): Overview[] {
  const { from, to } = periodRange(filters, now);
  const { sports, minKm, maxKm, startsNear, endsNear } = filters;
  return activities.filter((a) => {
    const startedAt = Date.parse(a.startedAt);
    const kilometers = a.distanceMeters / 1000;
    return (
      startedAt >= from &&
      startedAt < to &&
      (sports === null || sports.includes(a.sport)) &&
      (minKm === null || kilometers >= minKm) &&
      (maxKm === null || kilometers <= maxKm) &&
      (startsNear === null || isNear(a.ends?.start, startsNear)) &&
      (endsNear === null || isNear(a.ends?.end, endsNear))
    );
  });
}

const isNear = (place: Point | undefined, near: Near): boolean => place !== undefined && metersBetween(place, near) <= near.meters;

/** As the crow flies. */
export function metersBetween(a: Point, b: Point): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6_371_009 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// ---- what there is to choose from ----

/**
 * The sports to offer: those with an activity in the period, and the picked ones, which would otherwise
 * hide. The most frequent of all time first, so they don't move about when the period changes.
 */
export function sportsToOffer(activities: Overview[], filters: Filters, now: Date): string[] {
  const counts = new Map<string, number>();
  for (const { sport } of activities) counts.set(sport, (counts.get(sport) ?? 0) + 1);
  const inPeriod = new Set(matching(activities, { ...NO_FILTERS, period: filters.period, from: filters.from, to: filters.to }, now).map((a) => a.sport));
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([sport]) => sport)
    .filter((sport) => inPeriod.has(sport) || filters.sports?.includes(sport));
}

/** The picked sports once this one is tapped; null (all) when none is left. */
export function toggled(sports: string[] | null, sport: string): string[] | null {
  const next = sports?.includes(sport) ? sports.filter((s) => s !== sport) : [...(sports ?? []), sport];
  return next.length === 0 ? null : next;
}

/** The whole kilometers around the distances in the period and sports; null when there is nothing to choose between. */
export function distanceScale(activities: Overview[], filters: Filters, now: Date): { min: number; max: number } | null {
  const distances = matching(activities, { ...filters, minKm: null, maxKm: null, startsNear: null, endsNear: null }, now).map((a) => a.distanceMeters / 1000);
  if (distances.length === 0) return null;
  const min = Math.floor(Math.min(...distances));
  const max = Math.ceil(Math.max(...distances));
  return min < max ? { min, max } : null;
}

export type FrequentPlace = Point & { count: number };

/** Starts this close together are one place. */
const ONE_PLACE_METERS = 500;

/**
 * Where most activities start (or end), the busiest first: the place with the most others around it, then
 * the same with those left. Someone who moved gets each home.
 */
export function frequentPlaces(activities: Overview[], end: 'start' | 'end', limit = 6): FrequentPlace[] {
  let left = activities.flatMap((a) => (a.ends === null ? [] : [a.ends[end]]));
  const places: FrequentPlace[] = [];
  while (places.length < limit && left.length > 0) {
    let around: Point[] = [];
    for (const place of left) {
      const near = left.filter((p) => isNear(p, { ...place, meters: ONE_PLACE_METERS }));
      if (near.length > around.length) around = near;
    }
    const middle = { latitude: average(around.map((p) => p.latitude)), longitude: average(around.map((p) => p.longitude)) };
    places.push({ ...middle, count: around.length });
    const counted = new Set(around);
    left = left.filter((p) => !counted.has(p));
  }
  return places;
}

const average = (numbers: number[]): number => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

// ---- in the page's address ----

/** Kept in the tab: the proxy logs addresses, and a start place is often home. The address only says that one is set. */
const PLACES = 'personal-hub.activities.places';

const isDay = (text: string | null): text is string => text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

/** The filters of an address; what it does not say, says wrongly or the page does not have, is not filtered. `?from=` alone is a custom period. */
export function filtersOf(search: URLSearchParams, storage: Pick<Storage, 'getItem'> = sessionStorage, has: readonly FilterKind[] = ACTIVITY_FILTERS): Filters {
  const from = isDay(search.get('from')) ? search.get('from') : null;
  const to = isDay(search.get('to')) ? search.get('to') : null;
  const named = PERIODS.find((p) => p.value === search.get('period') && p.value !== 'custom')?.value;
  const period = named ?? (from !== null || to !== null ? 'custom' : 'all');
  const sports = (search.get('sport') ?? '').split(',').filter((sport) => sport !== '');
  const kilometers = (name: string) => {
    const text = search.get(name);
    return text !== null && /^\d+(\.\d+)?$/.test(text) ? Number(text) : null;
  };
  const near = (search.get('near') ?? '').split(',');
  const places = near.some((end) => end === 'start' || end === 'end') ? keptPlaces(storage) : {};
  const source = SOURCES.find((s) => s.value !== null && s.value === search.get('source'))?.value ?? null;
  const said: Filters = {
    source,
    period,
    from: period === 'custom' ? from : null,
    to: period === 'custom' ? to : null,
    sports: sports.length === 0 ? null : sports,
    minKm: kilometers('min'),
    maxKm: kilometers('max'),
    startsNear: (near.includes('start') && places.start) || null,
    endsNear: (near.includes('end') && places.end) || null,
  };
  return {
    ...NO_FILTERS,
    ...(has.includes('source') && { source: said.source }),
    ...(has.includes('period') && { period: said.period, from: said.from, to: said.to }),
    ...(has.includes('sports') && { sports: said.sports }),
    ...(has.includes('distance') && { minKm: said.minKm, maxKm: said.maxKm }),
    ...(has.includes('places') && { startsNear: said.startsNear, endsNear: said.endsNear }),
  };
}

function keptPlaces(storage: Pick<Storage, 'getItem'>): { start?: Near; end?: Near } {
  try {
    return JSON.parse(storage.getItem(PLACES) ?? '{}');
  } catch {
    return {};
  }
}

/** The address of a page with these filters (`/activities?period=this-year&sport=cycling`); keeps the places for `filtersOf`. */
export function addressWith(path: string, filters: Filters, storage: Pick<Storage, 'setItem'> = sessionStorage): string {
  const query: string[] = [];
  if (filters.source !== null) query.push(`source=${filters.source}`);
  if (filters.period !== 'all' && filters.period !== 'custom') query.push(`period=${filters.period}`);
  if (filters.period === 'custom' && filters.from !== null) query.push(`from=${filters.from}`);
  if (filters.period === 'custom' && filters.to !== null) query.push(`to=${filters.to}`);
  if (filters.sports !== null) query.push(`sport=${filters.sports.map(encodeURIComponent).join(',')}`);
  if (filters.minKm !== null) query.push(`min=${filters.minKm}`);
  if (filters.maxKm !== null) query.push(`max=${filters.maxKm}`);
  const near = [filters.startsNear && 'start', filters.endsNear && 'end'].filter((end) => end !== null);
  if (near.length > 0) {
    storage.setItem(PLACES, JSON.stringify({ start: filters.startsNear ?? undefined, end: filters.endsNear ?? undefined }));
    query.push(`near=${near.join(',')}`);
  }
  return query.length === 0 ? path : `${path}?${query.join('&')}`;
}

// ---- in words ----

/** The filters that are on, one each, with what takes it off. */
export function activeFilters(filters: Filters): { key: string; label: string; without: Filters }[] {
  const active: { key: string; label: string; without: Filters }[] = [];
  const { source, period, from, to, sports, minKm, maxKm, startsNear, endsNear } = filters;
  if (source !== null) active.push({ key: 'source', label: SOURCES.find((s) => s.value === source)!.label, without: { ...filters, source: null } });
  if (period !== 'all' && !(period === 'custom' && from === null && to === null)) {
    const label = period === 'custom' ? daysText(from, to) : PERIODS.find((p) => p.value === period)!.label;
    active.push({ key: 'period', label, without: { ...filters, period: 'all', from: null, to: null } });
  }
  for (const sport of sports ?? []) {
    active.push({ key: `sport ${sport}`, label: sportName(sport), without: { ...filters, sports: toggled(sports, sport) } });
  }
  if (minKm !== null || maxKm !== null) {
    const label = maxKm === null ? `from ${minKm} km` : minKm === null ? `up to ${maxKm} km` : `${minKm} to ${maxKm} km`;
    active.push({ key: 'distance', label, without: { ...filters, minKm: null, maxKm: null } });
  }
  if (startsNear !== null) active.push({ key: 'start', label: `starts within ${radiusText(startsNear.meters)}`, without: { ...filters, startsNear: null } });
  if (endsNear !== null) active.push({ key: 'end', label: `ends within ${radiusText(endsNear.meters)}`, without: { ...filters, endsNear: null } });
  return active;
}

function daysText(from: string | null, to: string | null): string {
  const text = (isoDay: string) => new Date(midnight(isoDay, 0)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (from !== null && to !== null) return from === to ? text(from) : `${text(from)} to ${text(to)}`;
  return from !== null ? `since ${text(from)}` : `until ${text(to!)}`;
}

/** 800 → `800 m`, 1500 → `1.5 km`. */
export const radiusText = (meters: number): string => (meters < 1000 ? `${meters} m` : `${Number((meters / 1000).toFixed(1))} km`);
