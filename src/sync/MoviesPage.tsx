import { useCallback, useEffect, useState } from 'react';
import { graphql } from '../api.ts';
import type { PageProps } from '../shell/Shell.tsx';
import { Back, ErrorNote, PageHead } from '../ui/parts.tsx';
import { useApi } from '../useApi.ts';
import { credit } from './Discovery.tsx';
import { MovieRows } from './MovieRows.tsx';
import { movies, moviesQuery, recentMovies, upcoming, type Discoveries, type Movie } from './movies.ts';

export function MoviesPage({ token, navigate, search, onSessionExpired }: PageProps) {
  const { run, error } = useApi(onSessionExpired);
  const [list, setList] = useState<Movie[]>();
  const [genre, setGenre] = useState(search.get('genre') ?? '');
  const [year, setYear] = useState(search.get('year') ?? '');
  const [unknown, setUnknown] = useState(search.has('unknown'));
  const [text, setText] = useState(search.get('q') ?? '');
  const reload = useCallback(() => run(async () => {
    const first = await graphql<Discoveries>(token, moviesQuery);
    const data = await recentMovies(first, (query, variables) => graphql(token, query, variables));
    setList(movies(data.syncItems.nodes));
  }), [run, token]);
  useEffect(() => void reload(), [reload]);

  const filters = new URLSearchParams({ movies: '1' });
  if (genre) filters.set('genre', genre);
  if (year) filters.set('year', year);
  if (unknown) filters.set('unknown', '1');
  if (text) filters.set('q', text);
  const query = filters.toString();
  useEffect(() => { history.replaceState(null, '', '/sources?' + query); }, [query]);

  const now = new Date();
  const current = now.getFullYear();
  const eligible = list?.filter(m => upcoming(m, current, unknown)) ?? [];
  const genres = [...new Set([genre, ...eligible.flatMap(m => m.genres)].filter(Boolean))].sort();
  const years = [...new Set([year, ...eligible.map(m => String(m.year ?? ''))].filter(Boolean))].sort();
  const shown = eligible.filter(m => (!year || String(m.year) === year)
    && (!genre || m.genres.includes(genre)) && m.title.toLowerCase().includes(text.trim().toLowerCase()));

  return <>
    <Back to="/sources" label="Sources" navigate={navigate} />
    <PageHead title="Movie discoveries" sub="Sorted by when we first saw each movie on IMDb. Some may already be out." />
    <ErrorNote message={error} onRetry={() => void reload()} />
    {!list && !error && <p className="muted">Loading…</p>}
    {list && <>
      <div className="form">
        <input type="search" aria-label="Search discoveries" placeholder="Search by title" value={text} onChange={e => setText(e.target.value)} />
        <div className="two">
          <select aria-label="Genre" value={genre} onChange={e => setGenre(e.target.value)}>
            <option value="">All genres</option>
            {genres.map(g => <option key={g}>{g}</option>)}
          </select>
          <select aria-label="Release year" value={year} onChange={e => setYear(e.target.value)}>
            <option value="">{current} onward</option>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
        <label className="check"><input type="checkbox" checked={unknown} onChange={e => {
          setUnknown(e.target.checked);
          setYear('');
          if (!e.target.checked && !list.some(m => m.year && m.genres.includes(genre))) setGenre('');
        }} />Include unknown release years</label>
        <div className="card">
          <MovieRows list={shown} now={now} navigate={navigate} query={query} />
        </div>
      </div>
    </>}
    {credit}
  </>;
}
