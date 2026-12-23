import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MovieList, opening, type WaitedMovie } from './WaitedMovies.tsx';

const now = new Date('2026-12-22T23:30:00Z');
const movie = (change: Partial<WaitedMovie> = {}): WaitedMovie => ({
  imdbId: 'tt9000001', title: 'Papírsárkányok', originalTitle: 'Paper Kites', year: 2026, url: 'https://www.imdb.com/title/tt9000001/',
  names: [{ title: 'Papírsárkányok', needsYear: false }, { title: 'Paper Kites', needsYear: true }],
  opensOn: null, release: null, releaseUrl: null, ...change,
});
const draw = (...movies: WaitedMovie[]) => renderToStaticMarkup(<MovieList movies={movies} now={now} />);

describe('Movies waited for', () => {
  it('says when one opens, by the day in Budapest', () => {
    expect(opening('2026-12-23', now)).toBe('Opens today');
    expect(opening('2026-12-22', now)).toBe('Opened 22 Dec 2026');
    expect(opening('2027-01-07', now)).toBe('Opens 7 Jan 2027');
    expect(opening(null, now)).toBe('Not in the cinema calendar');
  });

  it('shows the titles looked for until an upload is found', () => {
    expect(draw(movie())).toContain('Looked for as Papírsárkányok, Paper Kites (with the year)');
    const found = draw(movie({ release: 'Papírsárkányok 1080p', releaseUrl: 'https://ncore.example/1' }));
    expect(found).toContain('<a href="https://ncore.example/1" target="_blank" rel="noreferrer">Papírsárkányok 1080p</a>');
    expect(found).not.toContain('Looked for');
  });

  it('says that the watchlist has no movie yet', () => {
    expect(draw()).toContain('No movie yet.');
  });
});
