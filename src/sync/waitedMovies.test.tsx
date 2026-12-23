import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { about, isVideo, Player } from './Trailer.tsx';
import { MovieList, opening } from './WaitedMovies.tsx';
import type { WaitedMovie } from './waitedMovies.ts';

const now = new Date('2026-12-22T23:30:00Z');
const movie = (change: Partial<WaitedMovie> = {}): WaitedMovie => ({
  imdbId: 'tt9000001', title: 'Papírsárkányok', originalTitle: 'Paper Kites', year: 2026, url: 'https://www.imdb.com/title/tt9000001/',
  names: [{ title: 'Papírsárkányok', needsYear: false }, { title: 'Paper Kites', needsYear: true }],
  opensOn: null, release: null, releaseUrl: null, trailers: [], ...change,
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
    expect(found).toContain('<a class="lit" href="https://ncore.example/1" target="_blank" rel="noreferrer">Papírsárkányok 1080p</a>');
    expect(found).not.toContain('Looked for');
  });

  it('lists its trailers, each leading to the player', () => {
    const list = draw(movie({ trailers: [
      { video: 'made-up-002', name: 'Előzetes', language: 'hu', publishedAt: '2026-11-20T14:00:00.000Z' },
      { video: 'made-up-001', name: 'Official Trailer', language: 'en', publishedAt: '2026-11-05T14:00:00.000Z' },
    ] }));
    expect(list).toMatch(/<a class="btn play" href="\/sources\?trailer=made-up-002">.*Előzetes.*Hungarian.*<\/a><a class="btn play" href="\/sources\?trailer=made-up-001">.*Official Trailer/);
    expect(draw(movie())).not.toContain('Trailers of');
  });

  it('plays a trailer with YouTube told which site shows it', () => {
    const player = renderToStaticMarkup(<Player video="made-up-001" title="Official Trailer" />);
    expect(player).toContain('src="https://www.youtube-nocookie.com/embed/made-up-001?');
    expect(player).toContain('referrerPolicy="strict-origin-when-cross-origin"');
    expect(about({ video: 'made-up-002', name: 'Előzetes', language: 'hu', publishedAt: '2026-11-20T14:00:00.000Z' })).toBe('Hungarian · 20 Nov 2026');
  });

  it('takes nothing but the id of a video', () => {
    expect(['made-up-001', '-_abcDEF012'].every(isVideo)).toBe(true);
    expect(['', 'made-up-0011', '../../x?y=1', 'made-up-001\n'].some(isVideo)).toBe(false);
  });

  it('says that the watchlist has no movie yet', () => {
    expect(draw()).toContain('No movie yet.');
  });
});
