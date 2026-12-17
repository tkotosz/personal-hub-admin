import { field, type SyncItem } from './api.ts';
import type { Ask } from '../home/widget.ts';

export const moviesQuery = `query MovieDiscoveries($after: String) {
  syncItems(source: "imdbdiscovery", first: 100, after: $after) {
    nodes { id title firstSeenAt fields { name values } }
    pageInfo { hasNextPage endCursor }
  }
}`;

type Item = Pick<SyncItem, 'id' | 'title' | 'firstSeenAt' | 'fields'>;
export type Discoveries = { syncItems: { nodes: Item[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } };

// Sync keeps 200 recent changes by default and serves up to 100 per page.
export async function recentMovies(data: Discoveries, ask: Ask): Promise<Discoveries> {
  const { nodes, pageInfo } = data.syncItems;
  if (!pageInfo.hasNextPage || !pageInfo.endCursor) return data;
  const next = await ask(moviesQuery, { after: pageInfo.endCursor }) as Discoveries;
  return { syncItems: { ...next.syncItems, nodes: [...nodes, ...next.syncItems.nodes] } };
}

export type Movie = { id: string; title: string; year: number | null; genres: string[]; seen: string };

export function movies(items: Item[]): Movie[] {
  const unique = new Map<string, Movie>();
  // Newest revision wins. A correction doesn't change the original discovery date.
  for (const item of items) {
    const id = field(item, 'imdbId');
    if (!id || !/^tt\d+$/.test(id) || unique.has(id)) continue;
    const seen = field(item, 'firstSeen');
    unique.set(id, {
      id, title: item.title, year: Number(field(item, 'year')) || null,
      genres: item.fields.find(f => f.name === 'genres')?.values ?? [],
      seen: seen && Number.isFinite(Date.parse(seen)) ? seen : item.firstSeenAt,
    });
  }
  return [...unique.values()].sort((a, b) => Date.parse(b.seen) - Date.parse(a.seen));
}

export function upcoming(movie: Movie, year: number, unknown: boolean) {
  return movie.year === null ? unknown : movie.year >= year;
}
