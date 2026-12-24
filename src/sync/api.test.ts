import { describe, expect, it } from 'vitest';
import { every, field, host, sourceState, type SyncItem, type SyncSource } from './api.ts';

const source = (changes: Partial<SyncSource> = {}, status: Partial<SyncSource['status']> = {}): SyncSource => ({
  id: 's1',
  name: 'telex',
  kind: 'FEED',
  enabled: true,
  fetchEverySeconds: 1800,
  keep: 200,
  feedUrl: 'https://telex.hu/rss',
  itemLink: 'LINK',
  topic: 'HUNGARY',
  announcing: true,
  connection: null,
  givesExports: false,
  fetchAsked: false,
  createdAt: '2026-12-16T08:00:00.000Z',
  itemCount: 50,
  newestItemAt: null,
  ...changes,
  status: { lastFetchAt: '2026-12-16T09:00:00.000Z', lastSuccessAt: '2026-12-16T09:00:00.000Z', failingSince: null, lastProblem: null, ...status },
});

describe('sources', () => {
  it('names how a source stands', () => {
    expect(sourceState(source())).toEqual({ tone: 'ok', text: 'following' });
    expect(sourceState(source({ enabled: false }, { failingSince: '2026-12-16T09:00:00.000Z' }))).toEqual({ tone: 'plain', text: 'off' });
    expect(sourceState(source({}, { failingSince: '2026-12-16T09:00:00.000Z' }))).toEqual({ tone: 'bad', text: 'failing' });
    expect(sourceState(source({}, { lastFetchAt: null }))).toEqual({ tone: 'warn', text: 'not fetched yet' });
  });

  it('shows an interval in minutes, hours and days', () => {
    expect(every(300)).toBe('5 min');
    expect(every(1800)).toBe('30 min');
    expect(every(3600)).toBe('1 h');
    expect(every(5400)).toBe('1 h 30 min');
    expect(every(86400)).toBe('1 d');
    expect(every(108000)).toBe('1 d 6 h');
  });

  it("shows a feed's site", () => {
    expect(host('https://www.youtube.com/feeds/videos.xml?channel_id=x')).toBe('youtube.com');
    expect(host('not a url')).toBe('not a url');
    expect(host(null)).toBe('');
  });

  it("reads an item's fields", () => {
    const item: SyncItem = {
      id: 'i1',
      source: 'telex',
      title: 'A',
      url: null,
      publishedAt: null,
      firstSeenAt: '2026-12-16T09:00:00.000Z',
      fields: [{ name: 'category', values: ['Belföld', 'Sport'] }],
    };
    expect(field(item, 'category')).toBe('Belföld, Sport');
    expect(field(item, 'author')).toBeNull();
  });
});
