import { SessionExpired } from '../api.ts';
import type { Ask } from '../home/widget.ts';
import type { SyncSource } from '../sync/api.ts';
import { releasesQuery, type Releases } from '../sync/releases.ts';
import { cutoff, shift, stories, opening, mix, type Item, type Story } from './edition.ts';

type Source = Pick<SyncSource, 'name' | 'kind' | 'enabled' | 'itemLink'> & {
  youtubeStatus: { identity: string | null; incomplete: number } | null;
  status: { failingSince: string | null };
};
type Connection<T> = { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
const sources = `query MorningSources($after: String) {
  page: syncSources(first: 100, after: $after) {
    nodes { name kind enabled itemLink status { failingSince } youtubeStatus { identity incomplete } }
    pageInfo { hasNextPage endCursor }
  }
}`;
const fields = `nodes { id source sourceItemId title url publishedAt firstSeenAt fields { name values } }
  pageInfo { hasNextPage endCursor }`;
const articles = `query MorningArticles($source: String!, $since: DateTime!, $after: String) {
  page: syncItems(first: 100, source: $source, since: $since, after: $after) { ${fields} }
}`;
const videos = `query MorningVideos($since: DateTime!, $after: String) {
  page: syncYouTubeUploads(first: 100, since: $since, after: $after) { ${fields} }
}`;

async function pages<T>(ask: Ask, query: string, variables = {}): Promise<T[]> {
  const result: T[] = [];
  const cursors = new Set<string>();
  let after: string | null = null;
  for (;;) {
    const { page } = (await ask(query, { ...variables, after })) as { page: Connection<T> };
    result.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return result;
    after = page.pageInfo.endCursor;
    if (!after || cursors.has(after)) throw new Error('The feed changed while loading.');
    cursors.add(after);
  }
}

export type Edition = { cards: Story[]; warnings: string[] };
export async function loadEdition(ask: Ask, day: string): Promise<Edition> {
  const since = new Date(cutoff(shift(day, -1))).toISOString();
  const enabled = (await pages<Source>(ask, sources)).filter((s) => s.enabled);
  const warnings: string[] = [];
  const jobs: Promise<Story[]>[] = [];
  function include(name: string, load: () => Promise<Story[]>) {
    jobs.push(
      load().catch((error) => {
        if (error instanceof SessionExpired) throw error;
        warnings.push(name + ' unavailable');
        return [];
      }),
    );
  }

  // Put today's openings ahead of discovery updates for the same film.
  if (enabled.some((s) => s.kind === 'TMDB'))
    include('Cinema', async () => {
      const { syncReleases: page, connectionsStatus } = (await ask(releasesQuery, {
        region: 'HU',
        from: day,
        through: day,
        first: 100,
      })) as Releases;
      if (
        !connectionsStatus.credentials.some(
          (c) => c.provider === 'tmdb' && c.status === 'CONNECTED' && c.grants.some((g) => g.service === 'sync'),
        )
      )
        return [];
      if (page.failed || page.stale) warnings.push('Cinema dates may be stale');
      return page.nodes.filter((f) => f.day === day).map(opening);
    });

  for (const source of enabled) {
    const { name, kind } = source;
    // GUID feeds are download listings. Only include articles that link to a page.
    if ((kind === 'FEED' && source.itemLink === 'LINK') || kind === 'IMDBDISCOVERY') {
      include(name, async () => stories(await pages<Item>(ask, articles, { source: name, since }), day, kind === 'FEED' ? 'feed' : 'movie'));
    } else if (kind === 'YOUTUBE' && source.youtubeStatus?.identity) {
      include('YouTube', async () => {
        const { connectionsStatus } = (await ask(
          'query MorningAccess { connectionsStatus { credentials { provider status grants { service } } } }',
          {},
        )) as Pick<Releases, 'connectionsStatus'>;
        if (
          !connectionsStatus.credentials.some(
            (c) => c.provider === 'youtube' && c.status === 'CONNECTED' && c.grants.some((g) => g.service === 'sync'),
          )
        ) {
          warnings.push('YouTube disconnected');
          return [];
        }
        if (source.youtubeStatus?.incomplete) warnings.push('Some channels are still syncing');
        return stories(await pages<Item>(ask, videos, { since }), day, 'video');
      });
    } else continue;
    if (source.status.failingSince) warnings.push(name + ' may be stale');
  }
  return { cards: mix((await Promise.all(jobs)).flat()), warnings };
}
