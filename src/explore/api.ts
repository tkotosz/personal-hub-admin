import { graphql, type UserError } from '../api.ts';
import { periodDays, type FilterKind, type Filters } from '../activities/filters.ts';
import type { Photo } from '../photos/api.ts';

/** What the owner said about a place by hand; it wins over what the activities and the photos say. */
export type Mark = { been: boolean; year: number | null };

/** What is told of a country, a region and a town alike. The numbers count what the filter lets through. */
export type Explored = {
  name: string;
  visited: boolean;
  dayCount: number;
  activityCount: number;
  photoCount: number;
  /** YYYY-MM-DD; null when only a mark says that the owner was there. */
  firstDay: string | null;
  lastDay: string | null;
  mark: Mark | null;
};

/** How many towns a country or a region has, and how many of them the owner was in. */
export type WithTowns = {
  /** Null while they are not read, and for a country whose towns the service does not read. */
  townCount: number | null;
  visitedTownCount: number;
};

export type Country = Explored & WithTowns & {
  /** ISO 3166-1, such as FR. */
  code: string;
  /** Null until its regions were read. */
  regionCount: number | null;
  visitedRegionCount: number;
};

/** `id`: OpenStreetMap's, such as `relation/123`; the country's code for a country without regions. */
export type Region = Explored & WithTowns & { id: string };
export type OpenedCountry = Country & { regions: Region[] };

/** A town in a list. `passed`: only its border was crossed, so it is still to visit; its numbers are those of passing. */
export type Town = Pick<Explored, 'name' | 'visited' | 'dayCount' | 'firstDay' | 'mark'> & { id: string; passed: boolean };
export type OpenedRegion = Region & { countryCode: string; countryName: string; towns: Town[] };
/** Where a town is. `regionId` is the country's code in a country without regions. */
type Whereabouts = { countryCode: string; countryName: string; regionId: string; regionName: string };
export type PlacedTown = Town & Whereabouts;
export type OpenedTown = Explored & Whereabouts & { id: string; passed: boolean };

export type DayActivity = { id: string; name: string; sport: string };
export type Day = { day: string; activities: DayActivity[]; photoCount: number; photoIds: string[] };
export type Days = { nodes: Day[]; totalCount: number };

export type Status = {
  /** Names of the countries whose regions are still to be read. */
  waitingFor: string[];
  /** The same for their towns. */
  waitingForTowns: string[];
  problem: string | null;
  sports: { sport: string }[];
};

/** A country to choose from every one there is. */
export type AnyCountry = Pick<Country, 'code' | 'name' | 'visited' | 'mark'>;

/** Borders by a country's code or the id of a region or a town, as encoded rings. */
export type Shapes = Map<string, string[]>;

/** The filters Explore has; here the service filters. */
export const EXPLORE_FILTERS: readonly FilterKind[] = ['source', 'period', 'sports'];

export type FilterInput = { source?: 'ACTIVITIES' | 'PHOTOS'; sports?: string[]; from?: string; to?: string };

/** The filters as the service takes them. */
export function filterInput(filters: Filters, now: Date): FilterInput {
  return {
    ...(filters.source !== null && { source: filters.source === 'photos' ? 'PHOTOS' : 'ACTIVITIES' }),
    ...(filters.sports !== null && { sports: filters.sports }),
    ...periodDays(filters, now),
  };
}

const EXPLORED = 'name visited dayCount activityCount photoCount firstDay lastDay mark { been year }';
const TOWNS = 'townCount visitedTownCount';
const COUNTRY = `code ${EXPLORED} regionCount visitedRegionCount ${TOWNS}`;
/** Little of each: a region can have hundreds of them. */
const TOWN = 'id name visited passed dayCount firstDay mark { been year }';
const WHERE = 'countryCode countryName regionId regionName';

/** The countries the owner was in, the one with the most days first. */
export async function loadWorld(token: string, filter: FilterInput): Promise<Country[]> {
  const query = `query ExploreWorld($filter: ExploreFilterInput) { exploreCountries(filter: $filter) { ${COUNTRY} } }`;
  return (await graphql<{ exploreCountries: Country[] }>(token, query, { filter })).exploreCountries;
}

/** One country with every region of it; null: there is none with this code. */
export async function loadCountry(token: string, code: string, filter: FilterInput): Promise<OpenedCountry | null> {
  const query = `query ExploreCountry($code: ID!, $filter: ExploreFilterInput) { exploreCountry(code: $code, filter: $filter) { ${COUNTRY} regions { id ${EXPLORED} ${TOWNS} } } }`;
  return (await graphql<{ exploreCountry: OpenedCountry | null }>(token, query, { code, filter })).exploreCountry;
}

export async function loadRegion(token: string, id: string, filter: FilterInput): Promise<OpenedRegion | null> {
  const query = `query ExploreRegion($id: ID!, $filter: ExploreFilterInput) { exploreRegion(id: $id, filter: $filter) { id countryCode countryName ${EXPLORED} ${TOWNS} towns { ${TOWN} } } }`;
  return (await graphql<{ exploreRegion: OpenedRegion | null }>(token, query, { id, filter })).exploreRegion;
}

/** Every town the owner was in or passed through, the newest first. */
export async function loadTowns(token: string, filter: FilterInput): Promise<PlacedTown[]> {
  const query = `query ExploreTowns($filter: ExploreFilterInput) { exploreTowns(filter: $filter) { ${TOWN} ${WHERE} } }`;
  return (await graphql<{ exploreTowns: PlacedTown[] }>(token, query, { filter })).exploreTowns;
}

export async function loadTown(token: string, id: string, filter: FilterInput): Promise<OpenedTown | null> {
  const query = `query ExploreTown($id: ID!, $filter: ExploreFilterInput) { exploreTown(id: $id, filter: $filter) { id passed ${WHERE} ${EXPLORED} } }`;
  return (await graphql<{ exploreTown: OpenedTown | null }>(token, query, { id, filter })).exploreTown;
}

/** How many of a day's photos are shown. */
export const PHOTOS_A_DAY = 6;

/** A place with days. A city can be a region and a town with the same id, so the id alone does not tell which. */
export type DayPlace = { at: 'region' | 'town'; id: string };

/** The days at a region or a town, the latest first: apart from its numbers, a page at a time. */
export async function loadDays(token: string, { at, id }: DayPlace, filter: FilterInput, first: number, offset: number): Promise<Days> {
  const query = `query ExploreDays($id: ID!, $filter: ExploreFilterInput, $first: Int!, $offset: Int!) {
    place: ${at === 'town' ? 'exploreTown' : 'exploreRegion'}(id: $id, filter: $filter) {
      days(first: $first, offset: $offset) { totalCount nodes { day photoCount photoIds(first: ${PHOTOS_A_DAY}) activities { id } } }
    }
  }`;
  type AskedDays = { totalCount: number; nodes: (Omit<Day, 'activities'> & { activities: { id: string }[] })[] };
  const { place } = await graphql<{ place: { days: AskedDays } | null }>(token, query, { id, filter, first, offset });
  if (place === null) return { nodes: [], totalCount: 0 };
  const { totalCount, nodes } = place.days;
  // By their ids, not in the question above: there, one deleted since the service last looked fails the whole answer.
  const known = new Map((await loadByIds<DayActivity>(token, 'activity', 'id name sport', nodes.flatMap((d) => d.activities.map((a) => a.id)))).map((a) => [a.id, a]));
  return { totalCount, nodes: nodes.map((d) => ({ ...d, activities: d.activities.flatMap((a) => known.get(a.id) ?? []) })) };
}

export async function loadStatus(token: string): Promise<Status> {
  return (await graphql<{ exploreStatus: Status }>(token, 'query ExploreStatus { exploreStatus { waitingFor waitingForTowns problem sports { sport } } }')).exploreStatus;
}

/** Every country there is, by name, to add one of them. */
export async function loadEveryCountry(token: string): Promise<AnyCountry[]> {
  const { exploreCountries } = await graphql<{ exploreCountries: AnyCountry[] }>(token, 'query ExploreEveryCountry { exploreCountries(all: true) { code name visited mark { been year } } }');
  return exploreCountries.toSorted((a, b) => a.name.localeCompare(b.name, 'en'));
}

// ---- the borders: asked for apart from the numbers, as no filter changes them ----

/** Of the countries the owner was in, whatever the filter. */
export async function loadWorldShapes(token: string): Promise<Shapes> {
  const { exploreCountries } = await graphql<{ exploreCountries: { code: string; shape: string[] }[] }>(token, 'query ExploreWorldShapes { exploreCountries { code shape } }');
  return new Map(exploreCountries.map((c) => [c.code, c.shape]));
}

/** Of a country and every region of it. */
export async function loadCountryShapes(token: string, code: string): Promise<Shapes> {
  const { exploreCountry } = await graphql<{ exploreCountry: { shape: string[]; regions: { id: string; shape: string[] }[] } | null }>(
    token,
    'query ExploreCountryShapes($code: ID!) { exploreCountry(code: $code) { shape regions { id shape } } }',
    { code },
  );
  // a country without regions is its own region, whose border is the finer one
  return new Map(exploreCountry === null ? [] : [[code, exploreCountry.shape], ...exploreCountry.regions.map((r): [string, string[]] => [r.id, r.shape])]);
}

type Shape = { id: string; shape: string[] };
const shapesOf = (places: Shape[]): Shapes => new Map(places.map((p) => [p.id, p.shape]));

/** Of a region and every town of it. A city that is both has one id, and then the town's border, the finer one. */
export async function loadRegionShapes(token: string, id: string): Promise<Shapes> {
  const { exploreRegion } = await graphql<{ exploreRegion: (Shape & { towns: Shape[] }) | null }>(
    token,
    'query ExploreRegionShapes($id: ID!) { exploreRegion(id: $id) { id shape towns { id shape } } }',
    { id },
  );
  return exploreRegion === null ? new Map() : shapesOf([exploreRegion, ...exploreRegion.towns]);
}

export async function loadTownShape(token: string, id: string): Promise<Shapes> {
  const { exploreTown } = await graphql<{ exploreTown: Shape | null }>(token, 'query ExploreTownShape($id: ID!) { exploreTown(id: $id) { id shape } }', { id });
  return shapesOf(exploreTown === null ? [] : [exploreTown]);
}

/** Of every town the owner was in or passed through, whatever the filter, and of the regions of their countries. */
export async function loadTownsShapes(token: string): Promise<Shapes> {
  const { exploreTowns } = await graphql<{ exploreTowns: (Shape & { countryCode: string })[] }>(token, 'query ExploreTownsShapes { exploreTowns { id countryCode shape } }');
  // not region by region: for each of those the service works out its whole country
  const codes = [...new Set(exploreTowns.map((t) => t.countryCode))];
  if (codes.length === 0) return new Map();
  const query = `query ExploreRegionsShapes(${codes.map((_, i) => `$code${i}: ID!`).join(', ')}) { ${codes.map((_, i) => `n${i}: exploreCountry(code: $code${i}) { regions { id shape } }`).join(' ')} }`;
  const countries = await graphql<Record<string, { regions: Shape[] } | null>>(token, query, Object.fromEntries(codes.map((code, i) => [`code${i}`, code])));
  return shapesOf([...Object.values(countries).flatMap((c) => c?.regions ?? []), ...exploreTowns]);
}

// ---- what the owner says by hand ----

type MarkPayload = { userErrors: UserError[] };

export async function markExplored(token: string, place: string, been: boolean, year: number | null): Promise<MarkPayload> {
  const data = await graphql<{ markExplored: MarkPayload }>(
    token,
    'mutation MarkExplored($input: MarkExploredInput!) { markExplored(input: $input) { userErrors { path code message } } }',
    { input: { place, been, year } },
  );
  return data.markExplored;
}

export async function unmarkExplored(token: string, place: string): Promise<MarkPayload> {
  const data = await graphql<{ unmarkExplored: MarkPayload }>(token, 'mutation UnmarkExplored($place: ID!) { unmarkExplored(place: $place) { userErrors { path code message } } }', { place });
  return data.unmarkExplored;
}

export const loadPhotos = (token: string, ids: string[]): Promise<Photo[]> =>
  loadByIds(token, 'photo', 'id link fileName kind takenAt description durationSeconds thumbnail', ids);

/** Activities or photos by their ids, asked for in one question; one that is gone is left out. */
async function loadByIds<T>(token: string, field: 'activity' | 'photo', fields: string, ids: string[]): Promise<T[]> {
  if (ids.length === 0) return [];
  const query = `query ExploreByIds(${ids.map((_, i) => `$id${i}: ID!`).join(', ')}) { ${ids.map((_, i) => `n${i}: ${field}(id: $id${i}) { ${fields} }`).join(' ')} }`;
  const data = await graphql<Record<string, T | null>>(token, query, Object.fromEntries(ids.map((id, i) => [`id${i}`, id])));
  return ids.map((_, i) => data[`n${i}`]).filter((one) => one !== null);
}
