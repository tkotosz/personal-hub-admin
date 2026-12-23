import { useCallback, useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';

/** A movie on the owner's IMDb watchlist: when it opens in Hungary, and its first upload to nCore. */
export type WaitedMovie = {
  imdbId: string; title: string; originalTitle: string; year: number | null; url: string;
  /** what it is looked for by on nCore; some only with the year, as another movie has the title too */
  names: { title: string; needsYear: boolean }[];
  opensOn: string | null; release: string | null; releaseUrl: string | null;
};

const query = `query WaitedMovies {
  syncWaitedMovies { imdbId title originalTitle year url names { title needsYear } opensOn release releaseUrl }
}`;

export function opening(opensOn: string | null, now: Date) {
  if (opensOn === null) return 'Not in the cinema calendar';
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(now);
  const day = new Date(opensOn + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return opensOn === today ? 'Opens today' : (opensOn < today ? 'Opened ' : 'Opens ') + day;
}

export function MovieList({ movies, now }: { movies: WaitedMovie[]; now: Date }) {
  if (!movies.length) return <p className="muted empty">No movie yet. They come with the next change of your IMDb watchlist.</p>;
  return movies.map(movie => <div key={movie.imdbId} className="r">
    <div className="t">
      <a href={movie.url} target="_blank" rel="noreferrer"><b>{movie.title}</b></a>
      <span>{[movie.originalTitle !== movie.title && movie.originalTitle, movie.year].filter(Boolean).join(' · ')}</span>
      <span>{opening(movie.opensOn, now)}</span>
      {movie.release === null
        ? <span>Looked for as {movie.names.map(name => name.title + (name.needsYear ? ' (with the year)' : '')).join(', ')}</span>
        : <span>On nCore: {movie.releaseUrl === null ? movie.release
          : <a href={movie.releaseUrl} target="_blank" rel="noreferrer">{movie.release}</a>}</span>}
    </div>
  </div>);
}

/** The movies the source `movies` looks for, with what it knows of each. */
export function WaitedMovies({ token, onSessionExpired }: Pick<PageProps, 'token' | 'onSessionExpired'>) {
  const { run, error } = useApi(onSessionExpired);
  const [movies, setMovies] = useState<WaitedMovie[]>();
  const reload = useCallback(() => run(async () =>
    setMovies((await graphql<{ syncWaitedMovies: WaitedMovie[] }>(token, query)).syncWaitedMovies)), [run, token]);
  useEffect(() => void reload(), [reload]);
  return <section aria-label="Movies you wait for">
    <h2>Movies you wait for</h2>
    <ErrorNote message={error} onRetry={() => void reload()} />
    {movies ? <div className="card list"><MovieList movies={movies} now={new Date()} /></div>
      : error === null && <p className="muted">Loading…</p>}
  </section>;
}
