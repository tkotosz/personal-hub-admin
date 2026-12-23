import { graphql, type UserError } from '../api.ts';

/** A manga on MangaUpdates. */
export type MangaSeries = { id: string; title: string; type: string; year: number | null; url: string };

/** A manga the owner is reading on MyAnimeList, and what the source `manga` found out about it. */
export type Manga = {
  malId: string; title: string; originalTitle: string; chaptersRead: number; url: string;
  /** null while it is not found surely */
  series: MangaSeries | null;
  latestRelease: { chapter: string; groups: string[]; addedAt: string } | null;
  /** those to choose from when it is not found surely */
  candidates: MangaSeries[];
  searchedAt: string | null;
};

const query = `query MangaBeingRead {
  syncManga {
    malId title originalTitle chaptersRead url series { id title type year url }
    latestRelease { chapter groups addedAt } candidates { id title type year url } searchedAt
  }
}`;

export const loadManga = async (token: string) => (await graphql<{ syncManga: Manga[] }>(token, query)).syncManga;

export async function chooseSeries(token: string, malId: string, seriesId: string) {
  return (await graphql<{ chooseSyncMangaSeries: { userErrors: UserError[] } }>(token,
    `mutation ChooseSyncMangaSeries($input: ChooseSyncMangaSeriesInput!) {
      chooseSyncMangaSeries(input: $input) { userErrors { path code message } }
    }`, { input: { malId, seriesId } })).chooseSyncMangaSeries;
}

const day = (time: string) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Budapest' });

/** What is known of its chapters. */
export function mangaState({ series, latestRelease, candidates, searchedAt }: Manga) {
  if (series === null) {
    if (searchedAt === null) return 'Not searched for yet';
    return candidates.length ? 'Not surely found: choose it above' : 'Not found on MangaUpdates. It is searched for again after a week.';
  }
  if (latestRelease === null) return 'No chapter known yet';
  const { chapter, groups, addedAt } = latestRelease;
  return `Latest: chapter ${chapter}${groups.length ? ' by ' + groups.join(', ') : ''}, ${day(addedAt)}`;
}

export const seriesLabel = ({ title, type, year }: MangaSeries) => title + ' (' + [type, year].filter(Boolean).join(', ') + ')';
