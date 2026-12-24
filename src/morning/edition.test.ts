import { describe, expect, it } from 'vitest';
import { cutoff, editionDay, leftOut, neighbor, pageOf, savedAfter, type Story } from './edition.ts';

const day = '2026-03-29';
const story = (id: string, extra: Partial<Story> = {}): Story => ({
  id,
  day,
  section: 'HUNGARY',
  title: 'Title ' + id,
  summary: '',
  source: 'north',
  url: 'https://example.com/' + id,
  publishedAt: null,
  papers: [],
  choice: null,
  ...extra,
});

describe('The morning edition', () => {
  it('switches at eight in Budapest, including the 23 and 25 hour days', () => {
    expect(editionDay(new Date('2026-03-29T05:59:59Z'))).toBe('2026-03-28');
    expect(editionDay(new Date('2026-03-29T06:00:00Z'))).toBe(day);
    expect((cutoff(day) - cutoff('2026-03-28')) / 3600000).toBe(23);
    expect((cutoff('2026-10-25') - cutoff('2026-10-24')) / 3600000).toBe(25);
    expect(editionDay(new Date('2027-01-01T06:59:59Z'))).toBe('2026-12-31');
  });

  it('goes from one kept edition to the next, over a morning that has none', () => {
    const days = ['2026-03-29', '2026-03-28', '2026-03-25'];
    expect(neighbor(days, '2026-03-28', -1)).toBe('2026-03-25');
    expect(neighbor(days, '2026-03-25', 1)).toBe('2026-03-28');
    expect(neighbor(days, '2026-03-25', -1)).toBeNull();
    expect(neighbor(days, '2026-03-30', -1)).toBe('2026-03-29');
  });

  it('says what was left out, where something was', () => {
    expect(leftOut([{ section: 'HUNGARY', found: 227, shown: 6 }, { section: 'CINEMA', found: 1, shown: 1 }, { section: 'VIDEOS', found: 9, shown: 6 }])).toBe(
      'Hungary 6 of 227 · YouTube 6 of 9',
    );
  });

  it('keeps saved stories, the last saved first, until they are read or taken back', () => {
    const saved = savedAfter([story('old', { choice: 'SAVED' })], story('new'), 'SAVED');
    expect(saved.map((s) => [s.id, s.choice])).toEqual([['new', 'SAVED'], ['old', 'SAVED']]);
    expect(savedAfter(saved, saved[1], 'READ').map((s) => s.id)).toEqual(['new']);
    expect(savedAfter(saved, saved[0], null).map((s) => s.id)).toEqual(['old']);
  });

  it('opens a film that has no page anywhere in the cinema calendar', () => {
    expect(pageOf(story('film', { section: 'CINEMA', url: null }))).toBe('/sources?releases=HU');
  });
});
