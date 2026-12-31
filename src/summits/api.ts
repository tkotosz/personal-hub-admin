import { graphql } from '../api.ts';
import { MAP_PATHS } from '../mapPage/addresses.ts';

/** A named peak or pass the owner reached, from the activities service (OpenStreetMap's data). */
export type Summit = {
  /** OpenStreetMap's, such as `node/123`. */
  id: string;
  kind: 'PEAK' | 'PASS';
  name: string;
  elevationMeters: number | null;
  latitude: number;
  longitude: number;
};

export type Visit = { activity: { id: string; name: string; sport: string }; reachedAt: string; isFirst: boolean };

export type VisitedSummit = Summit & { visitCount: number; firstVisitAt: string; lastVisitAt: string; visits: Visit[] };

/** A summit as an activity reached it. */
export type ReachedSummit = { summit: Summit; reachedAt: string; isFirst: boolean };

/** A named peak of a country, reached or not. */
export type Peak = Omit<Summit, 'kind'> & { isReached: boolean };

/** A reached summit among a country's peaks. */
export const asPeak = ({ id, name, elevationMeters, latitude, longitude }: VisitedSummit): Peak => ({ id, name, elevationMeters, latitude, longitude, isReached: true });

/** The peaks and the opened one, which may be of another year or lower. The same list when it is among them, or the map would draw it again. */
export const withPeak = (peaks: Peak[], opened: Peak | undefined): Peak[] => (opened === undefined || peaks.some((p) => p.id === opened.id) ? peaks : [...peaks, opened]);

export type SummitsStatus = {
  countries: { country: string; peaks: number; refreshedAt: string }[];
  activitiesWithoutPeaksAround: { id: string; name: string; startedAt: string }[];
};

const SUMMIT = 'id kind name elevationMeters latitude longitude';
/** What an activity's `summits` are asked for. */
export const REACHED = `summit { ${SUMMIT} } reachedAt isFirst`;

/** Every summit reached, the newest first, and what the hub knows of the map's peaks. */
export async function loadSummits(token: string): Promise<{ summits: VisitedSummit[]; summitsStatus: SummitsStatus }> {
  return graphql(
    token,
    `query Summits {
      summits { ${SUMMIT} visitCount firstVisitAt lastVisitAt visits { activity { id name sport } reachedAt isFirst } }
      summitsStatus { countries { country peaks refreshedAt } activitiesWithoutPeaksAround { id name startedAt } }
    }`,
  );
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
  const newest = (a: VisitedSummit, b: VisitedSummit) => Date.parse(b.firstVisitAt) - Date.parse(a.firstVisitAt);
  const by = {
    newest,
    highest: (a: VisitedSummit, b: VisitedSummit) => (b.elevationMeters ?? -Infinity) - (a.elevationMeters ?? -Infinity) || newest(a, b),
    visits: (a: VisitedSummit, b: VisitedSummit) => b.visitCount - a.visitCount || newest(a, b),
  };
  return [...summits].sort(by[order]);
}

/** The year a summit was reached first, in the browser's time zone. */
export const yearOf = (summit: Pick<VisitedSummit, 'firstVisitAt'>): number => new Date(summit.firstVisitAt).getFullYear();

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
