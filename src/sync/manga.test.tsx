import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MangaRows } from './MangaList.tsx';
import { mangaState, seriesLabel, type Manga } from './manga.ts';

const series = { id: '101', title: 'Iron Garden', type: 'Manhwa', year: 2022, url: 'https://www.mangaupdates.com/series/a' };
const manga = (change: Partial<Manga> = {}): Manga => ({
  malId: '7', title: 'Iron Garden', originalTitle: 'Tetsu no Niwa', chaptersRead: 40, url: 'https://myanimelist.net/manga/7',
  series, latestRelease: { chapter: '53b', groups: ['Example Scans', 'Late Scans'], addedAt: '2026-12-22T23:30:00.000Z' },
  candidates: [], searchedAt: '2026-12-20T10:00:00.000Z', ...change,
});

describe('Manga being read', () => {
  it('says which chapter is the latest, by the day in Budapest', () => {
    expect(mangaState(manga())).toBe('Latest: chapter 53b by Example Scans, Late Scans, 23 Dec 2026');
    expect(mangaState(manga({ latestRelease: { chapter: '9', groups: [], addedAt: '2026-12-01T10:00:00.000Z' } }))).toBe('Latest: chapter 9, 1 Dec 2026');
    expect(mangaState(manga({ latestRelease: null }))).toBe('No chapter known yet');
  });

  it('says why nothing is known of one', () => {
    const lost = { series: null, latestRelease: null };
    expect(mangaState(manga({ ...lost, searchedAt: null }))).toBe('Not searched for yet');
    expect(mangaState(manga(lost))).toContain('Not found on MangaUpdates.');
    expect(mangaState(manga({ ...lost, candidates: [series] }))).toContain('choose it above');
  });

  it('links to both sites', () => {
    const rows = renderToStaticMarkup(<MangaRows manga={[manga()]} />);
    expect(rows).toContain('href="https://myanimelist.net/manga/7"');
    expect(rows).toContain('href="https://www.mangaupdates.com/series/a"');
    expect(rows).toContain('You read 40');
    expect(renderToStaticMarkup(<MangaRows manga={[]} />)).toContain('No manga yet.');
  });

  it('tells two with the same title apart', () => {
    expect(seriesLabel(series)).toBe('Iron Garden (Manhwa, 2022)');
    expect(seriesLabel({ ...series, year: null })).toBe('Iron Garden (Manhwa)');
  });
});
