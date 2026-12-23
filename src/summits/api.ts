import { graphql } from '../api.ts';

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

export const summitPath = (id: string): string => `/summits?summit=${encodeURIComponent(id)}`;
