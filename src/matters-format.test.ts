import { describe, expect, it } from 'vitest';
import { addDays, countdown, daysBetween, duration, heading, longDay, shortDay, shortUrl, suggestTags, tagKey, when, withTag, years } from './matters-format.ts';

describe('matters formatting', () => {
  it('counts calendar days across months and years', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-14', '2026-12-21')).toBe(7);
    expect(daysBetween('2026-12-14', '2026-12-10')).toBe(-4);
  });

  it('writes days as the mockup does', () => {
    expect(shortDay('2026-12-14')).toBe('Mon 14 Dec');
    expect(longDay('2026-12-14')).toBe('Monday, 14 December');
    expect(shortDay('not a day')).toBe('not a day');
  });

  it('writes durations, years and the time pill', () => {
    expect(duration(60)).toBe('1 h');
    expect(duration(150)).toBe('2 h 30 min');
    expect(duration(45)).toBe('45 min');
    expect(years(35, 'AGE')).toBe('turns 35');
    expect(years(11, 'ANNIVERSARY')).toBe('11th anniversary');
    expect(years(22, 'ANNIVERSARY')).toBe('22nd anniversary');
    expect(when({ kind: 'AT', date: '2026-12-14', time: '17:30', durationMinutes: 60 })).toBe('Mon 14 Dec, 17:30 · 1 h');
    expect(when({ kind: 'DEADLINE', date: '2026-12-21', time: null, durationMinutes: null })).toBe('by Mon 21 Dec');
    expect(when({ kind: 'NONE', date: null, time: null, durationMinutes: null })).toBe('No time · collecting');
  });

  it('heats a deadline up as it nears', () => {
    expect(countdown('2026-12-15', '2026-12-14')).toMatchObject({ text: 'tomorrow', heat: 'hot' });
    expect(countdown('2026-12-21', '2026-12-14')).toMatchObject({ text: 'in 7 days', heat: 'warm' });
    expect(countdown('2027-01-30', '2026-12-14')).toMatchObject({ heat: 'calm', fill: 0.06 });
    expect(countdown('2026-12-10', '2026-12-14')).toMatchObject({ text: '4 days over', heat: 'hot', fill: 1 });
  });

  it('heads the Now screen', () => {
    expect(heading(1, 2)).toBe('1 today, 2 close deadlines');
    expect(heading(0, 1)).toBe('1 close deadline');
    expect(heading(0, 0)).toBe('A quiet week');
    expect(shortUrl('https://ride-notes.example/matra-gravel/')).toBe('ride-notes.example/matra-gravel');
  });

  it('adds a tag once, spelled as the one in use', () => {
    expect(tagKey('  Szerződés  Bank ')).toBe('szerzodes bank');
    expect(withTag(['Contract'], 'contract')).toEqual(['Contract']);
    expect(withTag([], ' car ', ['Car'])).toEqual(['Car']);
    expect(withTag(['Car'], '   ')).toEqual(['Car']);
  });

  it('offers tags in use that start with or hold what is typed', () => {
    const known = ['Contract', 'Car', 'Bank contract', 'Mortgage'];
    expect(suggestTags(known, ['Car'], 'con')).toEqual(['Contract', 'Bank contract']);
    expect(suggestTags(known, [], '', 2)).toEqual(['Contract', 'Car']);
  });
});
