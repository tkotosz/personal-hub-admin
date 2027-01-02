import { describe, expect, it } from 'vitest';
import type { Photo } from '../photos/api.ts';
import { comingOf, decided, MOST, pileOf, sortingOf, topOf, turned, undone, type Choice, type Said } from './sorting.ts';

const photo = (id: string, kind: Photo['kind'] = 'PHOTO'): Photo => ({ id, kind, link: '', fileName: `${id}.jpg`, takenAt: '2026-05-01T08:00:00Z', description: null, durationSeconds: null, thumbnailPath: null });
const said = (picked: string[] = [], passed: string[] = []): Said => ({ picked: new Set(picked), passed: new Set(passed) });
const all = (sets: Said) => ({ picked: [...sets.picked], passed: [...sets.passed] });
const after = (cards: string[], first: Said, ...choices: Choice[]) => choices.reduce((now, choice) => decided(now.sorting, now.said, choice), { sorting: sortingOf(cards), said: first });

describe('a pile', () => {
  const photos = [photo('a'), photo('b'), photo('film', 'VIDEO'), photo('c'), photo('d')];
  it('is the photos and videos nothing was said of, or the chosen ones, in their order', () => {
    const now = said(['d', 'a', 'film'], ['b']);
    expect(pileOf('rest', photos, now)).toEqual(['c']);
    expect(pileOf('chosen', photos, now)).toEqual(['a', 'film', 'd']);
  });
});

describe('a choice', () => {
  it('puts the photo on the page or passes it over, and the next one is on top', () => {
    const now = after(['a', 'b', 'c'], said(), 'yes', 'no');
    expect(all(now.said)).toEqual({ picked: ['a'], passed: ['b'] });
    expect(topOf(now.sorting.deck)).toBe('c');
  });
  it('takes a chosen one out, which is passed over then, and keeps another', () => {
    expect(all(after(['a', 'b'], said(['a', 'b']), 'no', 'yes').said)).toEqual({ picked: ['b'], passed: ['a'] });
  });
  it('changes nothing of a maybe, which comes again when the deck is through', () => {
    const now = after(['a', 'b', 'c'], said(), 'maybe', 'no', 'maybe');
    expect(all(now.said)).toEqual({ picked: [], passed: ['b'] });
    expect(now.sorting.deck).toEqual({ round: 1, cards: ['a', 'c'], at: 0, maybes: [] });
    const end = after(['a', 'b', 'c'], said(), 'maybe', 'no', 'maybe', 'yes', 'no');
    expect(all(end.said)).toEqual({ picked: ['a'], passed: ['b', 'c'] });
    expect(topOf(end.sorting.deck)).toBeNull();
  });
  it('comes again at once when a maybe is the last one', () => {
    const { deck } = after(['a'], said(), 'maybe').sorting;
    expect([topOf(deck), deck.round]).toEqual(['a', 1]);
  });
  it('adds none when there is no room, but keeps what is there', () => {
    const full = said(Array.from({ length: MOST }, (_, i) => `p${i}`));
    expect(topOf(after(['a', 'b'], full, 'yes').sorting.deck)).toBe('a');
    expect(topOf(after(['p0', 'p1'], full, 'yes').sorting.deck)).toBe('p1');
  });
});

describe('taking back', () => {
  it('brings each photo back as it was, over the rounds', () => {
    let now = after(['a', 'b'], said([], ['z']), 'maybe', 'yes', 'no');
    expect(all(now.said)).toEqual({ picked: ['b'], passed: ['z', 'a'] });
    now = undone(now.sorting)!;
    expect([topOf(now.sorting.deck), now.sorting.deck.round]).toEqual(['a', 1]);
    now = undone(now.sorting)!;
    expect([topOf(now.sorting.deck), now.sorting.deck.round, all(now.said)]).toEqual(['b', 0, { picked: [], passed: ['z'] }]);
    now = undone(now.sorting)!;
    expect(topOf(now.sorting.deck)).toBe('a');
    expect(undone(now.sorting)).toBeNull();
  });
});

describe('what comes next', () => {
  it('has the maybes after the rest of the deck', () => {
    const { deck } = after(['a', 'b', 'c', 'd'], said(), 'maybe').sorting;
    expect(comingOf(deck, 4)).toEqual(['c', 'd', 'a']);
    expect(comingOf(deck, 1)).toEqual(['c']);
  });
});

describe('a tap in the grid', () => {
  it('adds one that was passed over, and takes one away without passing it over', () => {
    expect(all(turned(said([], ['a']), 'a'))).toEqual({ picked: ['a'], passed: [] });
    expect(all(turned(said(['a']), 'a'))).toEqual({ picked: [], passed: [] });
  });
});
