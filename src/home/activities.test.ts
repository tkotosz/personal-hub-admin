import { day } from '@tkotosz/adventure-kit/words';
import { describe, expect, it } from 'vitest';
import { lastMondays, streak } from './widgets/activities.tsx';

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
