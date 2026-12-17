import { MovieRows } from '../../sync/MovieRows.tsx';
import { movies, moviesQuery, recentMovies, upcoming, type Discoveries } from '../../sync/movies.ts';
import { defineWidget } from '../widget.ts';

const filters = (option: string | null) => option === 'unknown' ? 'movies=1&unknown=1' : 'movies=1';

export const syncWidgets = [
  defineWidget<Discoveries>({
    id: 'sync.movies',
    service: 'sync',
    title: 'Movie discoveries',
    description: 'Five latest IMDb discoveries from this year onward',
    shape: 'list',
    options: [{ key: 'dated', label: 'This year onward' }, { key: 'unknown', label: 'Include unknown years' }],
    query: moviesQuery,
    more: recentMovies,
    draw: ({ syncItems }, option, now) => {
      const list = movies(syncItems.nodes).filter(m => upcoming(m, now.getFullYear(), option === 'unknown'));
      return <MovieRows list={list.slice(0, 5)} now={now} query={filters(option)} />;
    },
    link: option => '/sources?' + filters(option),
  }),
];
