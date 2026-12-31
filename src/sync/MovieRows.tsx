import { when } from '@tkotosz/adventure-kit/words';
import type { Movie } from './movies.ts';

export function MovieRows({ list, now, query, navigate }: {
  list: Movie[]; now: Date; query: string; navigate?: (to: string) => void;
}) {
  if (!list.length) return <p className="muted empty">No recent discoveries match these filters.</p>;
  return <div className="rows">
    {list.map(movie => {
      const to = '/sources?discovery=' + movie.id + '&' + query;
      return <div className="r" key={movie.id}>
        <a className="t" href={to} onClick={e => {
          if (!navigate || e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          navigate(to);
        }}>
          <b>{movie.title}</b>
          <span>{[movie.year ?? 'Year unknown', ...movie.genres].join(' · ')}</span>
        </a>
        {navigate && <span className="end">{when(movie.seen, now)}</span>}
        <a className="btn small" href={`https://www.imdb.com/title/${movie.id}/`} target="_blank"
          rel="noreferrer" aria-label={`View ${movie.title} on IMDb`} onClick={e => e.stopPropagation()}>IMDb ↗</a>
      </div>;
    })}
  </div>;
}
