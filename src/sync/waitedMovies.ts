import { graphql } from '../api.ts';

/** A trailer on YouTube. */
export type Trailer = { video: string; name: string; language: string; publishedAt: string };

/** A movie on the owner's IMDb watchlist: when it opens in Hungary, its first upload to nCore, and its trailers. */
export type WaitedMovie = {
  imdbId: string; title: string; originalTitle: string; year: number | null; url: string;
  /** what it is looked for by on nCore; some only with the year, as another movie has the title too */
  names: { title: string; needsYear: boolean }[];
  opensOn: string | null; release: string | null; releaseUrl: string | null;
  /** the newest first */
  trailers: Trailer[];
};

const query = `query WaitedMovies {
  syncWaitedMovies {
    imdbId title originalTitle year url names { title needsYear } opensOn release releaseUrl
    trailers { video name language publishedAt }
  }
}`;

export const loadWaitedMovies = async (token: string) =>
  (await graphql<{ syncWaitedMovies: WaitedMovie[] }>(token, query)).syncWaitedMovies;
