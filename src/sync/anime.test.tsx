import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { syncWidgets } from '../home/widgets/sync.tsx';
import { animeStatus, animeWindow, startLabel, type Anime, type UpcomingAnime } from './anime.ts';

const now = new Date('2026-12-27T23:00:00Z');
const widget = (id: string) => syncWidgets.find(w => w.id === id)!;
const anime = (startsOn: string, change: Partial<Anime> = {}): Anime => ({
  malId: startsOn, title: 'Harbor Stars ' + startsOn, originalTitle: 'Hoshi no Minato', format: 'tv', startsOn, list: null,
  url: 'https://myanimelist.net/anime/7', ...change,
});
const answer = (...nodes: Anime[]): UpcomingAnime => ({
  syncUpcomingAnime: {
    nodes, pageInfo: { hasNextPage: false, endCursor: null },
    source: { id: 'myanimelist', enabled: true, status: { lastSuccessAt: now.toISOString(), failingSince: null } },
  },
});
const draw = (id: string, data: UpcomingAnime) => renderToStaticMarkup(<>{widget(id).draw(data, null, now)}</>);

describe('Upcoming anime', () => {
  it('asks from today in Budapest, a week or 30 days ahead', () => {
    expect(animeWindow(new Date(+now - 1), 7)).toEqual({ from: '2026-12-27', through: '2027-01-03' });
    expect(widget('sync.newAnime').variables!(null, now)).toEqual({ from: '2026-12-28', through: '2027-01-04' });
    expect(widget('sync.plannedAnime').variables!(null, now)).toEqual({ from: '2026-12-28', through: '2027-01-27', list: 'PLANNED' });
  });

  it('says a day as exactly as it is known', () => {
    expect(startLabel('2027-01-08')).toMatch(/^Fri,? 8 Jan$/);
    expect(startLabel('2027-01')).toBe('Some time in January');
  });

  it('shows five with a day, and marks those on a list only among the new ones', () => {
    const days = ['2026-12', ...[1, 2, 3, 4, 5, 6].map(d => '2027-01-0' + d)];
    const data = answer(...days.map(d => anime(d, { list: 'PLANNED' })));
    const fresh = draw('sync.newAnime', data);
    expect(fresh.match(/class="r"/g)).toHaveLength(5);
    expect(fresh).not.toContain('Some time');
    expect(fresh).toContain('Planned · TV · Hoshi no Minato');
    expect(draw('sync.plannedAnime', data)).not.toContain('Planned · TV');
  });

  it('distinguishes nothing starting from a source that is off, failing or not read yet', () => {
    const data = answer();
    const { source } = data.syncUpcomingAnime;
    expect(draw('sync.newAnime', data)).toContain('No anime start in the next 7 days.');
    source.status.failingSince = now.toISOString();
    expect(animeStatus(source)).toContain('stale');
    source.status = { lastSuccessAt: null, failingSince: null };
    expect(animeStatus(source)).toContain('Waiting');
    expect(draw('sync.newAnime', data)).not.toContain('No anime start');
    source.enabled = false;
    expect(draw('sync.newAnime', data)).toContain('MyAnimeList is off.');
  });
});
