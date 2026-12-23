import { useCallback, useEffect, useState } from 'react';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { loadWaitedMovies, type Trailer, type WaitedMovie } from './waitedMovies.ts';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const about = (trailer: Trailer) => [trailer.language === 'hu' && 'Hungarian', day(trailer.publishedAt)].filter(Boolean).join(' · ');

/** YouTube's ids: nothing else goes into the player's address. */
export const isVideo = (id: string) => /^[a-zA-Z0-9_-]{11}$/.test(id);

/**
 * A video in YouTube's player. YouTube refuses to play when it is not told which site shows it, which the app's
 * Referrer-Policy hides everywhere else.
 */
export function Player({ video, title }: { video: string; title: string }) {
  return <iframe className="player" src={`https://www.youtube-nocookie.com/embed/${video}?playsinline=1&rel=0`} title={title}
    referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; fullscreen; picture-in-picture" />;
}

/** `/sources?trailer=<YouTube's id>`: a trailer of a movie waited for, and the movie's others. Notifications lead here. */
export function TrailerPage({ token, video, navigate, onSessionExpired }: PageProps & { video: string }) {
  const { run, error } = useApi(onSessionExpired);
  const [movies, setMovies] = useState<WaitedMovie[]>();
  const reload = useCallback(() => run(async () => setMovies(await loadWaitedMovies(token))), [run, token]);
  useEffect(() => void reload(), [reload]);
  const back = <Back to="/sources" label="Sources" navigate={navigate} />;
  if (!isVideo(video)) return <>{back}<p className="muted">There is no such trailer.</p></>;

  // it plays also when the movie is no longer on the watchlist, or not loaded yet
  const movie = movies?.find(movie => movie.trailers.some(trailer => trailer.video === video));
  const trailer = movie?.trailers.find(trailer => trailer.video === video);
  const others = movie?.trailers.filter(trailer => trailer.video !== video) ?? [];
  return <>
    {back}
    <PageHead title={movie?.title ?? 'Trailer'} sub={trailer && `${trailer.name} · ${about(trailer)}`} />
    <Player key={video} video={video} title={trailer?.name ?? 'Trailer'} />
    <div className="opts"><a className="btn" href={'https://www.youtube.com/watch?v=' + video} target="_blank" rel="noreferrer">Open on YouTube</a></div>
    <ErrorNote message={error} onRetry={() => void reload()} />
    {others.length > 0 && <section aria-label="More trailers">
      <h2>More trailers</h2>
      <div className="card list">{others.map(other => <a key={other.video} className="r" href={'/sources?trailer=' + other.video}>
        <div className="t"><b>{other.name}</b><span>{about(other)}</span></div>
      </a>)}</div>
    </section>}
  </>;
}
