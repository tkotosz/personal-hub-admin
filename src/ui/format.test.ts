import { describe, expect, it } from 'vitest';
import { lastMondays, streak } from '../home/widgets/activities.tsx';
import { count, day, hoursMinutes, isoWeek, km, size, sportName, startOf, when } from './format.ts';

describe('numbers', () => {
  it('writes counts, distances, times and sizes', () => {
    expect(count(12450)).toBe('12 450');
    expect(km(48612)).toBe('48.6 km');
    expect(km(412_300)).toBe('412 km');
    expect(hoursMinutes(8040)).toBe('2h 14m');
    expect(hoursMinutes(2700)).toBe('45m');
    expect(size(512)).toBe('512 B');
    expect(size(3165708)).toBe('3.0 MB');
    expect(sportName('trail_running')).toBe('Trail running');
    expect(sportName('made_up_v2')).toBe('Made up');
  });
});

describe('moments', () => {
  const now = new Date(2026, 11, 15, 18, 0);
  it('says how long ago', () => {
    expect(when(new Date(2026, 11, 15, 17, 48).toISOString(), now)).toBe('12 min ago');
    expect(when(new Date(2026, 11, 15, 9, 5).toISOString(), now)).toBe('09:05');
    expect(when(new Date(2026, 11, 14, 9, 5).toISOString(), now)).toBe('yesterday');
    expect(when(new Date(2026, 11, 12, 9, 5).toISOString(), now)).toBe('Sat');
    expect(when(new Date(2026, 10, 3).toISOString(), now)).toBe('3 Nov');
    expect(when(new Date(2025, 10, 3).toISOString(), now)).toBe('3 Nov 2025');
  });

  it('finds the start of the week and month', () => {
    expect(day(startOf('week', now))).toBe('2026-12-14');
    expect(day(startOf('week', new Date(2026, 11, 20)))).toBe('2026-12-14');
    expect(day(startOf('month', now))).toBe('2026-12-01');
  });

  it('keys weeks as ISO weeks', () => {
    expect(isoWeek(new Date(2026, 11, 14))).toBe('2026-W51');
    expect(isoWeek(new Date(2026, 0, 1))).toBe('2026-W01');
    expect(isoWeek(new Date(2027, 0, 1))).toBe('2026-W53');
    expect(isoWeek(new Date(2024, 11, 30))).toBe('2025-W01');
  });
});

describe('activity widgets', () => {
  const now = new Date(2026, 11, 15, 18, 0);
  it('counts the streak up to today, or up to yesterday before today has one', () => {
    expect(streak(new Set(['2026-12-15', '2026-12-14', '2026-12-13', '2026-12-11']), now)).toBe(3);
    expect(streak(new Set(['2026-12-14', '2026-12-13']), now)).toBe(2);
    expect(streak(new Set(['2026-12-12']), now)).toBe(0);
  });

  it('lists the last Mondays, this week last', () => {
    const mondays = lastMondays(3, now).map(day);
    expect(mondays).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
  });
});
