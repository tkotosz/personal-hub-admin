import { describe, expect, it } from 'vitest';
import { cutoff, editionDay, mix, opening, shift, stories, type Item } from './edition.ts';

const day = '2026-03-29';
const since = new Date(cutoff(shift(day, -1))).toISOString();
const until = new Date(cutoff(day)).toISOString();
const item = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  source: 'Morning',
  sourceItemId: id,
  url: 'https://example.com/' + id,
  title: 'Title ' + id,
  publishedAt: '2026-03-20T10:00:00Z',
  firstSeenAt: since,
  fields: [],
  ...extra,
});

describe('Budapest mornings', () => {
  it('switches at eight, including the 23 and 25 hour days', () => {
    expect(editionDay(new Date('2026-03-29T05:59:59Z'))).toBe('2026-03-28');
    expect(editionDay(new Date('2026-03-29T06:00:00Z'))).toBe(day);
    expect((cutoff(day) - cutoff('2026-03-28')) / 3600000).toBe(23);
    expect((cutoff('2026-10-25') - cutoff('2026-10-24')) / 3600000).toBe(25);
    expect(editionDay(new Date('2027-01-01T06:59:59Z'))).toBe('2026-12-31');
  });

  it('uses first sighting for late arrivals, publication for display and the next day for exact cutoff', () => {
    const rows = [item('late'), item('next', { firstSeenAt: until })];
    expect(stories(rows, day, 'feed').map((s) => [s.id, s.time])).toEqual([['late', rows[0].publishedAt]]);
    expect(stories(rows, shift(day, 1), 'feed').map((s) => s.id)).toEqual(['next']);
  });

  it('rejects unsafe links and duplicates, ignoring tracking parameters', () => {
    const rows = [
      item('first'),
      item('mirror', { url: 'https://example.com/first?utm_source=x#y' }),
      item('other', { title: 'TITLE FIRST' }),
      item('unsafe', { url: 'javascript:alert(1)' }),
      item('missing', { url: null }),
    ];
    expect(mix(stories(rows, day, 'feed')).map((s) => s.id)).toEqual(['first']);
  });

  it('rotates publications and channels, skips baselines, and limits the pile', () => {
    const news = Array.from({ length: 50 }, (_, i) => item(String(i)));
    news.push(item('other', { source: 'Another' }));
    const video = (id: string, channel: string) => item(id, { fields: [{ name: 'channelId', values: [channel] }] });
    const videos = [
      video('v1', 'a'),
      video('v2', 'a'),
      video('v3', 'b'),
      item('dup', { sourceItemId: 'v1' }),
      item('old', { fields: [{ name: 'baseline', values: ['yes'] }] }),
    ];
    const cards = mix([...stories(news, day, 'feed'), ...stories(videos, day, 'video')]);
    expect(cards).toHaveLength(18);
    expect(cards.slice(0, 3).map((s) => s.id)).toEqual(['0', 'v1', 'other']);
    expect(cards.filter((s) => s.section === 'YouTube').map((s) => s.id)).toEqual(['v1', 'v3', 'v2']);
  });

  it('keeps the edition when a film opening today has no page anywhere', () => {
    const film = { title: 'Example Film', originalTitle: 'Example Film', day, genres: [], limited: false, imdbId: null, tmdbId: null };
    const cards = mix([opening(film), ...stories([item('first')], day, 'feed')]);
    expect(cards.map((s) => s.title)).toEqual(['Title first', 'Example Film']);
    expect(cards[1].url).toBe('/sources?releases=HU');
  });
});
