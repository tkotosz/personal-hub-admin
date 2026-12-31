import { activityOverview } from './activities.ts';
import { encoded } from './polyline.ts';

/**
 * Made-up countries and regions for Explore: real codes, and shapes and regions that exist nowhere. France has six regions
 * (one inside another, one far away), Japan four, Iceland none, so it is its own one; Chile's are not read yet; Kenya is
 * there only by a mark, and Norway is marked as not visited. Marks are kept per session.
 *
 * France and Iceland have towns: Clos-Rond is a region and its only town, Hautes-Lanternes has none that was visited,
 * Pierre-Haute has none at all. Japan's are still to be read, and Kenya's never are.
 */
type Ring = [latitude: number, longitude: number][];
type Mark = { been: boolean; year: number | null };
type Visit = { day: string; activities: ReturnType<typeof activityOverview>; photos: number };
type Filter = { source?: 'ACTIVITIES' | 'PHOTOS'; sports?: string[]; from?: string; to?: string };
type Context = { session: string };
/** `isPassed`: the visits only crossed its border. */
type MockTown = { id: string; name: string; shape: string[]; visits: () => Visit[]; isPassed: boolean };
type MockRegion = { id: string; name: string; shape: string[]; visits: () => Visit[]; towns: MockTown[] | null };
type MockCountry = { code: string; name: string; shape: string[]; regions: MockRegion[] | null; visits: () => Visit[] };

const DAY = 86400_000;

/** A rectangle with wavy sides, so that two beside each other share theirs. */
function block(south: number, west: number, north: number, east: number): Ring {
  const steps = 12;
  const wave = (at: number) => 0.18 * Math.sin(at * 2.1) + 0.1 * Math.sin(at * 5.3);
  const along = (from: number, to: number) => Array.from({ length: steps }, (_, i) => from + ((to - from) * i) / steps);
  return [
    ...along(west, east).map((x): Ring[number] => [south + wave(x), x + wave(south)]),
    ...along(south, north).map((y): Ring[number] => [y + wave(east), east + wave(y)]),
    ...along(east, west).map((x): Ring[number] => [north + wave(x), x + wave(north)]),
    ...along(north, south).map((y): Ring[number] => [y + wave(west), west + wave(y)]),
    [south + wave(west), west + wave(south)],
  ];
}
const lines = (...rings: Ring[]) => rings.map((ring) => encoded(ring.map(([latitude, longitude]) => ({ latitude, longitude }))));

const onDay = (moment: string) => moment.slice(0, 10);
/** Every so many-th activity of the mock that went outdoors, from the given one. */
const activitiesFrom = (first: number, every: number) => (): Visit[] =>
  activityOverview().filter((a) => a.ends !== null && !a.sport.startsWith('virtual_')).filter((_, i) => i >= first && (i - first) % every === 0).map((a) => ({ day: onDay(a.startedAt), activities: [a], photos: 0 }));
/** Days with photos only, one after the other from the given one. */
const photosFrom = (day: string, counts: number[]) => (): Visit[] => counts.map((photos, i) => ({ day: onDay(new Date(Date.parse(day) + i * DAY).toISOString()), activities: [], photos }));
const all = (...parts: (() => Visit[])[]) => (): Visit[] => {
  const days = new Map<string, Visit>();
  for (const v of parts.flatMap((part) => part())) {
    const known = days.get(v.day);
    days.set(v.day, known === undefined ? v : { day: v.day, activities: [...known.activities, ...v.activities], photos: known.photos + v.photos });
  }
  return [...days.values()];
};
const never = (): Visit[] => [];

type Been = [visits: () => Visit[], isPassed?: boolean];
/** Towns side by side that fill the box, in rows from the southwest, numbered from the first id; `been` says of some that the owner was there. */
function townsIn([south, west, north, east]: [number, number, number, number], across: number, firstId: number, names: string[], been: Record<string, Been> = {}): MockTown[] {
  const down = Math.ceil(names.length / across);
  const [high, wide] = [(north - south) / down, (east - west) / across];
  return names.map((name, i) => {
    const [x, y] = [west + (i % across) * wide, south + Math.floor(i / across) * high];
    const [visits, isPassed = false] = been[name] ?? [never];
    return { id: `relation/${firstId + i}`, name, shape: lines(block(y, x, y + high, x + wide)), visits, isPassed };
  });
}

const region = (id: number, name: string, shape: string[], visits = never, towns: MockTown[] | null = null): MockRegion => ({ id: `relation/${id}`, name, shape, visits, towns });
const country = (code: string, name: string, shape: string[], regions: MockRegion[] | null, visits?: () => Visit[]): MockCountry => ({
  code, name, shape, regions, visits: visits ?? all(...(regions ?? []).map((r) => r.visits)),
});

const COUNTRIES: MockCountry[] = [
  country('FR', 'France', lines(block(43.5, -1, 49.5, 7), block(-21.4, 55.2, -20.9, 55.8)), [
    region(101, 'Bruyère-sur-Vent', lines(block(46.5, -1, 49.5, 3)), all(activitiesFrom(2, 2), photosFrom('2024-05-01', [4, 26, 6])), townsIn([46.5, -1, 49.5, 3], 5, 1101, [
      'Moulin-Bleu', 'Sainte-Plume', 'Roche-Tordue', 'Vieux-Grelot', 'Champ-Muet', 'Pont-des-Lutins', 'Lac-Égaré', 'Bois-Ronfleur', 'Tour-Penchante', 'Fontaine-Rousse',
      'Mare-aux-Hiboux', 'Clocher-Gris', 'Colline-Rayée', 'Passe-Brume', 'Trois-Chouettes', 'Belle-Écluse', 'Noix-sur-Mousse', 'Grand-Sabot', 'Petit-Sabot', "Val-d'Encre",
    ], {
      'Moulin-Bleu': [all(photosFrom('2024-05-01', [4, 26]), activitiesFrom(2, 6))], 'Sainte-Plume': [photosFrom('2024-05-03', [6])], 'Roche-Tordue': [activitiesFrom(4, 16)],
      'Vieux-Grelot': [activitiesFrom(6, 12), true], 'Mare-aux-Hiboux': [activitiesFrom(8, 24), true],
    })),
    region(102, 'Hautes-Lanternes', lines(block(46.5, 3, 49.5, 7), block(47.4, 4.4, 48.4, 5.6)), activitiesFrom(3, 12), townsIn([46.5, 3, 47.4, 7], 3, 1201, ['Lanterne-Basse', 'Lanterne-Haute', 'Mèche-Courte'])),
    region(103, 'Clos-Rond', lines(block(47.4, 4.4, 48.4, 5.6)), photosFrom('2023-08-11', [9]), townsIn([47.4, 4.4, 48.4, 5.6], 1, 103, ['Clos-Rond'], { 'Clos-Rond': [photosFrom('2023-08-11', [9])] })),
    region(104, 'Val-Cuivre', lines(block(43.5, -1, 46.5, 3)), photosFrom('2022-07-02', [3, 0, 12, 1]), townsIn([43.5, -1, 46.5, 3], 3, 1401, ['Tuile-Cuivrée', 'Sous-Enclume', 'Marteau-Vieux', 'Fil-de-Fer', 'Braise-Douce', 'Cuve-Ronde'], { 'Tuile-Cuivrée': [photosFrom('2022-07-02', [3, 0, 12])] })),
    region(105, 'Pierre-Haute', lines(block(43.5, 3, 46.5, 7)), never, []),
    region(106, 'Île-du-Loin', lines(block(-21.4, 55.2, -20.9, 55.8)), never, townsIn([-21.4, 55.2, -20.9, 55.8], 2, 1601, ['Port-Loin', 'Plage-Loin'])),
  ]),
  country('JP', 'Japan', lines(block(33, 131, 36, 141)), [
    region(201, 'Akarimori', lines(block(33, 131, 36, 134)), photosFrom('2019-04-03', [7, 2])),
    region(202, 'Kazehama', lines(block(33, 134, 36, 136.5)), photosFrom('2019-04-05', [5])),
    region(203, 'Mizutani', lines(block(33, 136.5, 36, 139))),
    region(204, 'Yukizono', lines(block(33, 139, 36, 141))),
  ]),
  country('IS', 'Iceland', lines(block(63.8, -22, 66, -15)), [{ id: 'IS', name: 'Iceland', shape: lines(block(63.8, -22, 66, -15)), visits: photosFrom('2021-09-14', [30, 8, 8]),
    towns: townsIn([63.8, -22, 66, -15], 2, 2101, ['Lambavík', 'Ullarnes', 'Gufudalur', 'Hrafnabær'], { Ullarnes: [photosFrom('2021-09-15', [8, 8])] }) }]),
  country('CL', 'Chile', lines(block(-40, -73, -25, -70.5)), null, photosFrom('2018-01-20', [6, 1])),
  country('KE', 'Kenya', lines(block(-3, 35, 3.5, 40.5)), [region(301, 'Mto Mwanga', lines(block(-3, 35, 0, 40.5))), region(302, 'Kilima Upepo', lines(block(0, 35, 3.5, 40.5)))]),
  country('NO', 'Norway', lines(block(59, 6, 64, 11)), null, photosFrom('2020-02-02', [1])),
  ...[['CI', "Côte d'Ivoire", 5, -8, 10, -3], ['NZ', 'New Zealand', -46, 168, -36, 176], ['PE', 'Peru', -15, -78, -4, -72], ['UY', 'Uruguay', -34.5, -58, -30.5, -54]].map(
    ([code, name, ...box]) => country(String(code), String(name), lines(block(...(box as [number, number, number, number]))), null),
  ),
];

const marks = new Map<string, Map<string, Mark>>();
function marksOf(session: string): Map<string, Mark> {
  const kept = marks.get(session) ?? new Map<string, Mark>([['KE', { been: true, year: 2012 }], ['NO', { been: false, year: null }], ['relation/203', { been: true, year: null }], ['relation/1105', { been: true, year: 2009 }]]);
  marks.set(session, kept);
  return kept;
}

/** What the filter lets through of each day. */
function through(visits: Visit[], filter: Filter): Visit[] {
  const { source, sports, from = '', to = '9999' } = filter;
  return visits
    .filter((v) => v.day >= from && v.day <= to)
    .map((v) => ({
      day: v.day,
      activities: source === 'PHOTOS' ? [] : v.activities.filter((a) => sports?.includes(a.sport) ?? true),
      photos: source === 'ACTIVITIES' || sports ? 0 : v.photos,
    }))
    .filter((v) => v.activities.length + v.photos > 0)
    .sort((a, b) => b.day.localeCompare(a.day));
}

/** A mark alone counts without a source and a sport, and in a period that holds its year. */
const doesCount = (mark: Mark | undefined, { source, sports, from, to }: Filter) =>
  mark?.been === true && !source && !sports && ((!from && !to) || (mark.year !== null && `${mark.year}-01-01` >= (from ?? '') && `${mark.year}-12-31` <= (to ?? '9999')));

function explored(name: string, visits: Visit[], mark: Mark | undefined, filter: Filter, isMarkedInside = false) {
  const days = mark?.been === false ? [] : through(visits, filter);
  return {
    name, mark: mark ?? null, visits: days,
    visited: mark?.been !== false && (days.length > 0 || isMarkedInside || doesCount(mark, filter)),
    dayCount: days.length,
    activityCount: days.reduce((sum, d) => sum + d.activities.length, 0),
    photoCount: days.reduce((sum, d) => sum + d.photos, 0),
    firstDay: days.at(-1)?.day ?? null,
    lastDay: days[0]?.day ?? null,
  };
}

function townOf(c: MockCountry, r: MockRegion, t: MockTown, filter: Filter, session: string) {
  const mark = marksOf(session).get(t.id);
  const own = explored(t.name, t.visits(), mark, filter);
  const visited = t.isPassed ? doesCount(mark, filter) : own.visited;
  return { id: t.id, countryCode: c.code, countryName: c.name, regionId: r.id, regionName: r.name, shape: t.shape, ...own, visited, passed: !visited && own.dayCount > 0 };
}

function regionOf(c: MockCountry, r: MockRegion, filter: Filter, session: string) {
  const towns = (r.towns ?? []).map((t) => townOf(c, r, t, filter, session));
  const visitedTowns = towns.filter((t) => t.visited);
  return {
    id: r.id, countryCode: c.code, countryName: c.name, shape: r.shape,
    towns: towns.toSorted((a, b) => a.name.localeCompare(b.name)), townCount: r.towns?.length ?? null, visitedTownCount: visitedTowns.length,
    ...explored(r.name, r.visits(), marksOf(session).get(r.id), filter, visitedTowns.length > 0),
  };
}

function countryOf(c: MockCountry, filter: Filter, session: string) {
  const regions = c.regions?.map((r) => regionOf(c, r, filter, session)) ?? [];
  const sum = (numbers: number[]) => numbers.reduce((all, n) => all + n, 0);
  return {
    code: c.code, shape: c.shape, regions, regionCount: c.regions?.length ?? null, visitedRegionCount: regions.filter((r) => r.visited).length,
    townCount: regions.some((r) => r.townCount !== null) ? sum(regions.map((r) => r.townCount ?? 0)) : null, visitedTownCount: sum(regions.map((r) => r.visitedTownCount)),
    ...explored(c.name, c.visits(), marksOf(session).get(c.code), filter, regions.some((r) => r.visited)),
  };
}

const found = (place: string) => COUNTRIES.find((c) => c.code === place || c.regions?.some((r) => r.id === place || r.towns?.some((t) => t.id === place)));

const everyTown = (filter: Filter, session: string) =>
  COUNTRIES.flatMap((c) => (c.regions ?? []).flatMap((r) => (r.towns ?? []).map((t) => townOf(c, r, t, filter, session))));

/** The towns an activity went through, by the activities service: three of those above, the second one for the first time. */
export const activityTowns = () => ['Moulin-Bleu', 'Sainte-Plume', 'Roche-Tordue'].map((name, i) => {
  const { id, firstDay } = everyTown({}, 'activities').find((t) => t.name === name)!;
  return { town: { id, name, country: 'FR' }, enteredAt: `${firstDay}T10:00:00Z`, isFirst: i === 1 };
});

export const exploreQueries = {
  exploreCountries: (_: unknown, { filter, all: every }: { filter?: Filter; all: boolean }, { session }: Context) => {
    const countries = COUNTRIES.map((c) => countryOf(c, filter ?? {}, session));
    const visited = countries.filter((c) => c.visited).sort((a, b) => b.dayCount - a.dayCount || a.name.localeCompare(b.name));
    return every ? [...visited, ...countries.filter((c) => !c.visited).sort((a, b) => a.name.localeCompare(b.name))] : visited;
  },
  exploreCountry: (_: unknown, { code, filter }: { code: string; filter?: Filter }, { session }: Context) => {
    const one = COUNTRIES.find((c) => c.code === code);
    return one === undefined ? null : countryOf(one, filter ?? {}, session);
  },
  exploreRegion: (_: unknown, { id, filter }: { id: string; filter?: Filter }, { session }: Context) => {
    const one = found(id);
    const own = one?.regions?.find((r) => r.id === id);
    return one === undefined || own === undefined ? null : regionOf(one, own, filter ?? {}, session);
  },
  exploreRegionBorders: (_: unknown, { ids }: { ids: string[] }) =>
    COUNTRIES.flatMap((c) => c.regions ?? []).filter((r) => ids.includes(r.id)).map(({ id, shape }) => ({ id, shape })),
  exploreTowns: (_: unknown, { filter }: { filter?: Filter }, { session }: Context) =>
    everyTown(filter ?? {}, session).filter((t) => t.visited || t.passed).sort((a, b) => (b.firstDay ?? '').localeCompare(a.firstDay ?? '')),
  exploreTown: (_: unknown, { id, filter }: { id: string; filter?: Filter }, { session }: Context) => everyTown(filter ?? {}, session).find((t) => t.id === id) ?? null,
  // the session `explore-problem` has one
  exploreStatus: (_: unknown, _arguments: unknown, { session }: Context) => ({
    waitingFor: ['Chile'], waitingForTowns: ['Japan'], problem: session === 'explore-problem' ? 'The photos service did not answer.' : null, firstDay: '2018-01-20',
    sports: ['hiking', 'road_biking', 'running', 'gravel_cycling'].map((sport, i) => ({ sport, activityCount: 20 - i })),
  }),
};

const days = ({ visits }: { visits: Visit[] }, { first, offset }: { first: number; offset: number }) => ({ nodes: visits.slice(offset, offset + first), totalCount: visits.length });

export const exploreTypes = {
  ExploreRegion: { days },
  ExploreTown: { days },
  ExploreSummit: { days },
  ExploreDay: {
    // the session `explore-deleted` has a deleted activity on every day
    activities: (day: Visit, _: unknown, { session }: Context) => (session === 'explore-deleted' ? [{ id: 'deleted' }, ...day.activities] : day.activities),
    photoCount: (day: Visit) => day.photos,
    photoIds: (day: Visit, { first }: { first: number }) => Array.from({ length: Math.min(first, day.photos) }, (_, i) => `${day.day}-${i}`),
  },
};

function changed(place: string, session: string, change: (marks: Map<string, Mark>) => void) {
  const one = found(place);
  if (one === undefined) return { country: null, userErrors: [{ path: ['input', 'place'], code: 'NOT_FOUND', message: 'There is no such place.' }] };
  change(marksOf(session));
  return { country: countryOf(one, {}, session), userErrors: [] };
}

export const exploreMutations = {
  markExplored: (_: unknown, { input }: { input: { place: string; been: boolean; year?: number | null } }, { session }: Context) =>
    // as the service: nobody was somewhere before 1900
    input.year && input.year < 1900
      ? { country: null, userErrors: [{ path: ['input', 'year'], code: 'INVALID_YEAR', message: 'Give a year from 1900 on.' }] }
      : changed(input.place, session, (all) => all.set(input.place, { been: input.been, year: input.year ?? null })),
  unmarkExplored: (_: unknown, { place }: { place: string }, { session }: Context) => changed(place, session, (all) => all.delete(place)),
};
