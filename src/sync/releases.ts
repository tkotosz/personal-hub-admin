import { graphql } from '../api.ts';

export const country = (option: string | null) => option === 'US' ? 'US' : 'HU';

export function releaseWindow(now: Date) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(now);
  const date = new Date(today + 'T00:00:00Z');
  const monday = date.getTime() - ((date.getUTCDay() + 6) % 7) * 86400000;
  const day = (i: number) => new Date(monday + i * 86400000).toISOString().slice(0, 10);
  return { today, start: day(0), sunday: day(6), through: day(13), end: day(29) };
}

export type Opening = {
  tmdbId: string; title: string; originalTitle: string; day: string;
  genres: string[]; limited: boolean; imdbId: string | null;
};

export type Releases = {
  connectionsStatus: { credentials: { provider: string; status: string; grants: { service: string }[] }[] };
  syncReleases: {
    nodes: Opening[]; source: { id: string; enabled: boolean; fetchAsked: boolean };
    refreshedAt: string | null; failed: boolean; stale: boolean; totalCount: number; missingIds: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
  };
};

export const releasesQuery = `query CinemaReleases($region: SyncRegion!, $from: String, $through: String, $first: Int!, $after: String) {
  connectionsStatus { credentials { provider status grants { service } } }
  syncReleases(region: $region, from: $from, through: $through, first: $first, after: $after) {
    nodes { tmdbId title originalTitle genres day limited imdbId }
    totalCount missingIds refreshedAt failed stale source { id enabled fetchAsked }
    pageInfo { hasNextPage endCursor }
  }
}`;

export function releaseStatus({ connectionsStatus, syncReleases: page }: Releases) {
  const connected = connectionsStatus.credentials.some(c => c.provider === 'tmdb' && c.status === 'CONNECTED'
    && c.grants.some(g => g.service === 'sync'));
  if (!connected) return 'Connect TMDB and grant access to sync.';
  if (page.failed) return page.refreshedAt ? 'Refresh failed. Showing stale dates.' : 'TMDB fetch failed.';
  if (!page.source.enabled) return 'TMDB schedule is off.';
  if (!page.refreshedAt) return 'Waiting for the first TMDB fetch.';
  if (page.stale) return 'Dates may be stale.';
  return null;
}

export async function calendar(token: string, region: string): Promise<Releases> {
  const load = (after: string | null) => graphql<Releases>(token, releasesQuery, { region, first: 100, after });
  const result = await load(null);
  const page = result.syncReleases;
  while (page.pageInfo.hasNextPage) {
    const next = (await load(page.pageInfo.endCursor)).syncReleases;
    if (!next.nodes.length || next.refreshedAt !== page.refreshedAt || next.pageInfo.endCursor === page.pageInfo.endCursor) {
      throw new Error('Calendar changed while loading. Please retry.');
    }
    page.nodes.push(...next.nodes);
    page.pageInfo = next.pageInfo;
  }
  return result;
}
