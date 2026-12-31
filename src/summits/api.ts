import { graphql, type UserError } from '../api.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';

/** A named peak or pass the owner reached, from the service explore (OpenStreetMap's data). */
export type Summit = {
  /** OpenStreetMap's, such as `node/123`. */
  id: string;
  kind: 'PEAK' | 'PASS';
  name: string;
  elevationMeters: number | null;
  latitude: number;
  longitude: number;
};

/** A summit an activity or a photo reached. A visit is a day there, such as `2026-05-01`. */
export type VisitedSummit = Summit & { dayCount: number; activityCount: number; firstDay: string; ignoresPhotos: boolean };

/** One only photos reached, and the owner said that they were not there. */
export type DeniedSummit = Omit<VisitedSummit, 'firstDay'> & { firstDay: null };

/** No activity went there: only the position of a photo says so. */
export const isByPhoto = (summit: Pick<VisitedSummit, 'activityCount'>): boolean => summit.activityCount === 0;

/** A summit as an activity reached it. */
export type ReachedSummit = { summit: Summit; reachedAt: string; isFirst: boolean };

/** A named peak of a country, reached or not. */
export type Peak = Omit<Summit, 'kind'> & { isReached: boolean };

/** A reached summit among a country's peaks. */
export const asPeak = ({ id, name, elevationMeters, latitude, longitude }: Summit): Peak => ({ id, name, elevationMeters, latitude, longitude, isReached: true });

/** The peaks and the opened one, which may be of another year or lower. The same list when it is among them, or the map would draw it again. */
export const withPeak = (peaks: Peak[], opened: Peak | undefined): Peak[] => (opened === undefined || peaks.some((p) => p.id === opened.id) ? peaks : [...peaks, opened]);

export type SummitsStatus = {
  countries: { country: string; peaks: number; refreshedAt: string }[];
  activitiesWithoutPeaksAround: { id: string; name: string; startedAt: string }[];
};

const SUMMIT = 'id kind name elevationMeters latitude longitude';
/** What an activity's `summits` are asked for. */
export const REACHED = `summit { ${SUMMIT} } reachedAt isFirst`;

export type Summits = { summits: VisitedSummit[]; denied: DeniedSummit[]; summitsStatus: SummitsStatus };

const EXPLORED = `${SUMMIT} dayCount activityCount firstDay ignoresPhotos`;
const isReached = (summit: VisitedSummit | DeniedSummit): summit is VisitedSummit => summit.firstDay !== null;

/** With what became of one of them. */
export const withSummit = ({ summits, denied, summitsStatus }: Summits, one: VisitedSummit | DeniedSummit): Summits => {
  const others = [...summits, ...denied].filter((s) => s.id !== one.id);
  const all = [...others, one];
  return { summits: all.filter(isReached), denied: all.filter((s) => !isReached(s)), summitsStatus };
};

/** Every summit reached, the newest first; those the owner said they were not on; and what the hub knows of the map's peaks. */
export async function loadSummits(token: string): Promise<Summits> {
  const { exploreSummits, summitsStatus } = await graphql<{ exploreSummits: (VisitedSummit | DeniedSummit)[]; summitsStatus: SummitsStatus }>(
    token,
    `query Summits {
      exploreSummits { ${EXPLORED} }
      summitsStatus { countries { country peaks refreshedAt } activitiesWithoutPeaksAround { id name startedAt } }
    }`,
  );
  return {
    summits: exploreSummits.filter(isReached),
    denied: exploreSummits.filter((s) => !isReached(s)),
    summitsStatus,
  };
}

/** Says that the owner was not there, so the summit's photos do not count, or takes it back. */
export async function ignorePhotos(token: string, id: string, ignore: boolean): Promise<{ summit: VisitedSummit | DeniedSummit | null; userErrors: UserError[] }> {
  const data = await graphql<{ ignoreSummitPhotos: { summit: VisitedSummit | DeniedSummit | null; userErrors: UserError[] } }>(
    token,
    `mutation IgnoreSummitPhotos($id: ID!, $ignore: Boolean!) { ignoreSummitPhotos(id: $id, ignore: $ignore) { summit { ${EXPLORED} } userErrors { path code message } } }`,
    { id, ignore },
  );
  return data.ignoreSummitPhotos;
}

/** Every named peak of a country; passes are not among them. */
export async function loadPeaks(token: string, country: string): Promise<Peak[]> {
  const { peaks } = await graphql<{ peaks: Peak[] }>(
    token,
    'query Peaks($country: String!) { peaks(country: $country) { id name elevationMeters latitude longitude isReached } }',
    { country },
  );
  return peaks;
}

/** `Hungary` for `HU`. */
export const countryName = (code: string): string => new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;

/** The least heights to choose from, in meters: ones that suit the country's highest peak. */
export function heightSteps(peaks: Pick<Peak, 'elevationMeters'>[]): number[] {
  const highest = peaks.reduce((max, p) => Math.max(max, p.elevationMeters ?? 0), 0);
  if (highest < 500) return [];
  if (highest < 1500) return [500, 700];
  return highest < 3000 ? [1000, 1500, 2000] : [1000, 2000, 3000];
}

/** The peaks of at least that height; those of unknown height only when any will do. */
export const ofHeight = (peaks: Peak[], least: number | null): Peak[] => (least === null ? peaks : peaks.filter((p) => p.elevationMeters !== null && p.elevationMeters >= least));

/** The peaks not reached yet, the highest first, those of unknown height last. */
export const stillToReach = (peaks: Peak[]): Peak[] =>
  peaks.filter((p) => !p.isReached).sort((a, b) => (b.elevationMeters ?? -Infinity) - (a.elevationMeters ?? -Infinity) || a.name.localeCompare(b.name));

export type Order = 'newest' | 'highest' | 'visits';

/** The summits in the order asked for; those of unknown height last among the highest. */
export function inOrder(summits: VisitedSummit[], order: Order): VisitedSummit[] {
  const newest = (a: VisitedSummit, b: VisitedSummit) => b.firstDay.localeCompare(a.firstDay);
  const by = {
    newest,
    highest: (a: VisitedSummit, b: VisitedSummit) => (b.elevationMeters ?? -Infinity) - (a.elevationMeters ?? -Infinity) || newest(a, b),
    visits: (a: VisitedSummit, b: VisitedSummit) => b.dayCount - a.dayCount || newest(a, b),
  };
  return [...summits].sort(by[order]);
}

/** The year a summit was reached first. */
export const yearOf = (summit: Pick<VisitedSummit, 'firstDay'>): number => Number(summit.firstDay.slice(0, 4));

/** How many summits were new in each year that had any, the latest year first. */
export function newPerYear(summits: VisitedSummit[]): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const s of summits) counts.set(yearOf(s), (counts.get(yearOf(s)) ?? 0) + 1);
  return [...counts].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
}

/** A reached summit opened, from the list of those new in the `year`: they stay on the map. */
export const summitPath = (id: string, year: number | null = null): string => `${MAP_PATHS.summits}?summit=${encodeURIComponent(id)}${year === null ? '' : `&year=${year}`}`;

/** The page of a country's peaks, of at least a height, and one of them opened. */
export function countryPath(country: string, height: number | null = null, summit: string | null = null): string {
  const query = new URLSearchParams({ country });
  if (height !== null) query.set('height', String(height));
  if (summit !== null) query.set('summit', summit);
  return `${MAP_PATHS.summits}?${query}`;
}
