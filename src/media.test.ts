// Unit tests of the media screen's helpers: the form to the API's input and back.
import { describe, expect, it } from 'vitest';
import { changesOf, dateText, formOf, inputOf, ratingText, thisMonth, type MediaEntry } from './media.ts';

const entry: MediaEntry = {
  id: 'm1',
  kind: 'BOOK',
  title: 'Glass Orchards',
  titles: { hungarian: null, english: null, original: 'Glass Orchards' },
  format: 'Paperback',
  year: 2019,
  creators: ['Mira Holt'],
  links: [{ site: 'goodreads', url: 'https://example.org/book/1' }],
  status: 'FINISHED',
  rating: { score: 4, scale: 5, outOfTen: 8 },
  note: null,
  progress: null,
  startedOn: null,
  finishedOn: '2025-03',
  ratedOn: null,
  times: 1,
  sourceIds: ['goodreads:1'],
  createdAt: '2026-12-13T20:00:00.000Z',
  updatedAt: '2026-12-13T20:00:00.000Z',
  deletedAt: null,
};

describe('media', () => {
  it('shows a rating on its own scale', () => {
    expect(ratingText({ score: 8, scale: 10, outOfTen: 8 })).toBe('8/10');
    expect(ratingText({ score: 4, scale: 5, outOfTen: 8 })).toBe('4/5 ★');
    expect(ratingText(null)).toBe('');
  });

  it('sends only what the form changed, an emptied field as null', () => {
    const form = formOf(entry);
    expect(changesOf(form, form)).toEqual({});
    expect(changesOf(form, { ...form, hungarianTitle: 'Üveg gyümölcsösök', format: '' })).toEqual({
      hungarianTitle: 'Üveg gyümölcsösök',
      format: null,
    });
  });

  it('keeps a 5-star rating on its scale unless its number changes', () => {
    const form = formOf(entry);
    expect(form.rating).toBe('8');
    expect(changesOf(form, { ...form, note: 'Re-read soon' })).toEqual({ note: 'Re-read soon' });
    expect(changesOf(form, { ...form, rating: '9' })).toEqual({ rating: { score: 9, scale: 10 } });
    expect(changesOf(form, { ...form, rating: '' })).toEqual({ rating: null });
  });

  it('reads creators and links one per line', () => {
    const input = inputOf({ ...formOf(null), originalTitle: 'Amber Line', creators: ' A. Director \n\n', links: 'imdb https://example.org/t/1' });
    expect(input.creators).toEqual(['A. Director']);
    expect(input.links).toEqual([{ site: 'imdb', url: 'https://example.org/t/1' }]);
    expect(input).not.toHaveProperty('times');
    expect(input.rating).toBeNull();
  });

  it('says when: finished, else rated', () => {
    expect(dateText({ finishedOn: '2025-03', ratedOn: '2025-04-01' })).toBe('finished 2025-03');
    expect(dateText({ finishedOn: null, ratedOn: '2014-04-28' })).toBe('rated 2014-04-28');
    expect(dateText({ finishedOn: null, ratedOn: null })).toBe('');
  });

  it('writes this month as a partial date', () => {
    expect(thisMonth(new Date(2026, 0, 5))).toBe('2026-01');
  });
});
