import { graphql, type UserError } from '../api.ts';

/** An anime that starts soon; the day is as exact as MyAnimeList has it (2027-01-08 or 2027-01). */
export type Anime = {
  malId: string; title: string; originalTitle: string; format: string; startsOn: string;
  list: 'WATCHING' | 'PLANNED' | null; url: string;
};

export type UpcomingAnime = {
  syncUpcomingAnime: {
    nodes: Anime[]; pageInfo: { hasNextPage: boolean; endCursor: string | null };
    source: { id: string; enabled: boolean; status: { lastSuccessAt: string | null; failingSince: string | null } };
  };
};

export type Unmatched = { anime: Pick<Anime, 'malId' | 'title' | 'originalTitle'>[]; releaseNames: string[] };

/** What the page shows: the owner's plans, or everything. */
export type AnimeList = 'planned' | 'all';
export const animeList = (value: string | null): AnimeList => value === 'planned' ? 'planned' : 'all';

/** Many start in the same weeks: the widgets ask for more than they show, as those without a day are left out. */
export const upcomingAnimeQuery = `query UpcomingAnime($from: String!, $through: String!, $list: SyncAnimeList, $first: Int = 50, $after: String) {
  syncUpcomingAnime(from: $from, through: $through, list: $list, first: $first, after: $after) {
    nodes { malId title originalTitle format startsOn list url }
    pageInfo { hasNextPage endCursor }
    source { id enabled status { lastSuccessAt failingSince } }
  }
}`;

/** From today in Budapest through that many days later. */
export function animeWindow(now: Date, days: number) {
  const from = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(now);
  return { from, through: new Date(Date.parse(from) + days * 86400000).toISOString().slice(0, 10) };
}

export const hasDay = ({ startsOn }: Pick<Anime, 'startsOn'>) => startsOn.length === 10;

const label = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });

export const startLabel = (startsOn: string) => startsOn.length === 10
  ? label(startsOn, { weekday: 'short', day: 'numeric', month: 'short' })
  : 'Some time in ' + label(startsOn + '-01', { month: 'long' });

const formats: Record<string, string> = { tv: 'TV', ova: 'OVA', ona: 'Web', movie: 'Movie', tv_special: 'TV special', special: 'Special', music: 'Music', cm: 'Ad', pv: 'Trailer' };
export const formatLabel = (format: string) => formats[format] ?? null;

export function animeStatus({ enabled, status }: UpcomingAnime['syncUpcomingAnime']['source']) {
  if (!enabled) return 'MyAnimeList is off.';
  if (status.failingSince !== null) return 'MyAnimeList could not be read. Dates may be stale.';
  return status.lastSuccessAt === null ? 'Waiting for the first MyAnimeList fetch.' : null;
}

export async function loadUpcomingAnime(token: string, list: AnimeList, now: Date) {
  const variables = { ...animeWindow(now, 30), list: list === 'planned' ? 'PLANNED' : null, first: 100 };
  const load = async (after: string | null) =>
    (await graphql<UpcomingAnime>(token, upcomingAnimeQuery, { ...variables, after })).syncUpcomingAnime;
  const result = await load(null);
  let { pageInfo } = result;
  while (pageInfo.hasNextPage) {
    const next = await load(pageInfo.endCursor);
    if (!next.nodes.length) break;
    result.nodes.push(...next.nodes);
    pageInfo = next.pageInfo;
  }
  return result;
}

/** Where an anime is on the owner's list, as the anime service says it. */
export const listStatuses = { WATCHING: 'watching', COMPLETED: 'completed', ON_HOLD: 'on hold', DROPPED: 'dropped', PLAN_TO_WATCH: 'planned' };
export type PlannedAnime = { entry: { status: keyof typeof listStatuses } | null; added: boolean; userErrors: UserError[] };

/** Puts an anime on the owner's list at MyAnimeList; one that is on it keeps its status. */
export async function planAnime(token: string, malId: string) {
  return (await graphql<{ planAnime: PlannedAnime }>(token,
    `mutation PlanAnime($malId: ID!) {
      planAnime(malId: $malId) { entry { status } added userErrors { path code message } }
    }`, { malId })).planAnime;
}

export async function loadUnmatchedAnime(token: string) {
  return (await graphql<{ syncUnmatchedAnime: Unmatched }>(token,
    'query UnmatchedAnime { syncUnmatchedAnime { anime { malId title originalTitle } releaseNames } }')).syncUnmatchedAnime;
}

export async function chooseReleaseName(token: string, malId: string, releaseName: string) {
  return (await graphql<{ chooseSyncReleaseName: { userErrors: UserError[] } }>(token,
    `mutation ChooseSyncReleaseName($input: ChooseSyncReleaseNameInput!) {
      chooseSyncReleaseName(input: $input) { userErrors { path code message } }
    }`, { input: { malId, releaseName } })).chooseSyncReleaseName;
}
