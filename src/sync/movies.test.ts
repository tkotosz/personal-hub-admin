import { expect, it } from 'vitest';
import { movies, recentMovies, upcoming } from './movies.ts';

function item(id: string, year: string, seen: string) {
  return {
    id, title: id, firstSeenAt: '2026-06-05T10:00:00Z',
    fields: [{ name: 'imdbId', values: [id] }, { name: 'year', values: [year] }, { name: 'firstSeen', values: [seen] }],
  };
}

it('keeps the newest revision across pages but orders by original discovery', async () => {
  const first = { syncItems: {
    nodes: [item('tt1', '2027', '2026-06-01 10:00:00+00'), item('tt2', '2026', '2026-06-03 10:00:00+00')],
    pageInfo: { hasNextPage: true, endCursor: 'next' },
  } };
  const data = await recentMovies(first, async (_, variables) => {
    expect(variables).toEqual({ after: 'next' });
    return { syncItems: { nodes: [item('tt1', '2025', '2026-06-01 10:00:00+00')] } };
  });
  expect(movies(data.syncItems.nodes).map(m => [m.id, m.year])).toEqual([['tt2', 2026], ['tt1', 2027]]);
});

it('excludes past releases and malformed ids, with unknown years opt-in', () => {
  const list = movies([item('tt1', '2025', ''), item('tt2', '', ''), item('tt3', '2026', ''), item('../', '2027', '')]);
  expect(list.filter(m => upcoming(m, 2026, false)).map(m => m.id)).toEqual(['tt3']);
  expect(list.filter(m => upcoming(m, 2026, true)).map(m => m.id)).toEqual(['tt2', 'tt3']);
});
