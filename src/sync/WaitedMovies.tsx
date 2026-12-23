import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { ErrorNote } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadWaitedMovies, type WaitedMovie } from './waitedMovies.ts';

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
          : <a className="lit" href={movie.releaseUrl} target="_blank" rel="noreferrer">{movie.release}</a>}</span>}
      {movie.trailers.length > 0 && <div className="opts" role="group" aria-label={'Trailers of ' + movie.title}>
        {movie.trailers.map(trailer => <a key={trailer.video} className="btn play" href={'/sources?trailer=' + trailer.video}>
          <i aria-hidden="true">▶</i><span>{trailer.name}</span>{trailer.language === 'hu' && <small>Hungarian</small>}
        </a>)}
      </div>}
    </div>
  </div>);
}

/** The movies the source `movies` looks for, with what it knows of each. */
export function WaitedMovies({ token, onSessionExpired }: Pick<PageProps, 'token' | 'onSessionExpired'>) {
  const { run, error } = useApi(onSessionExpired);
  const [movies, setMovies] = useState<WaitedMovie[]>();
  const reload = useCallback(() => run(async () => setMovies(await loadWaitedMovies(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  return <section aria-label="Movies you wait for">
    <h2>Movies you wait for</h2>
    <ErrorNote message={error} onRetry={() => void reload()} />
    {movies ? <div className="card list"><MovieList movies={movies} now={new Date()} /></div>
      : error === null && <p className="muted">Loading…</p>}
  </section>;
}
