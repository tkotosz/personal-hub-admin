import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kindText, seasonLabel, sourceText, startsText, which, type SeasonAnime } from './api.ts';

const anime = (fields: Partial<SeasonAnime>) => ({ format: 'tv', episodes: 12, studios: ['Studio Pier'], ...fields }) as SeasonAnime;

describe("a season's anime", () => {
  it('tells the start as exactly as it is known', () => {
    expect(startsText('2027-01-08')).toMatch(/^Starts Fri,? 8 Jan 2027$/);
    expect(startsText('2027-02')).toBe('Some time in February 2027');
    expect(startsText('2027')).toBe('Some time in 2027');
    expect(startsText(null)).toBe('Start not known yet');
  });
  it('says what it is, without what is not known', () => {
    expect(kindText(anime({}))).toBe('TV · 12 episodes · Studio Pier');
    expect(kindText(anime({ format: 'movie', episodes: 1, studios: [] }))).toBe('Movie');
    expect(kindText(anime({ format: 'unknown', episodes: null, studios: [] }))).toBe('');
    expect(sourceText('light_novel')).toBe('Light novel');
    expect(sourceText(null)).toBeNull();
  });
  it('names the season, the next one unless this one is asked for', () => {
    expect(seasonLabel({ year: 2027, name: 'WINTER' })).toBe('Winter 2027');
    expect([which(null), which('x'), which('this')]).toEqual(['next', 'next', 'this']);
  });
  it('may load covers from MyAnimeList', () => {
    const headers = readFileSync(new URL('../../nginx/security-headers.inc.template', import.meta.url), 'utf8');
    expect(headers).toMatch(/img-src [^;]*https:\/\/cdn\.myanimelist\.net/);
  });
});
