import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { startPlan } from './core/planning.ts';
import { countPlanned, LunchTile } from './LunchTile.tsx';

const now = new Date('2026-12-23T12:00:00Z');
const weeks = (...all: [string, number[]][]) => ({ syncTeletalWeeks: { weeks: all.map(([week, days]) => ({ week, days })) } });
const saved = (plan: object | null, settings: object | null = null) => async () => ({
  plan: plan && { document: plan },
  settings: settings && { document: settings },
});
const drawn = async (...asked: Parameters<typeof countPlanned>) => renderToStaticMarkup(<LunchTile {...await countPlanned(...asked)} />);

describe('the Home widget of Tálválogató', () => {
  it('counts the decided days of the first week that still has one to order for', async () => {
    // Christmas week has a menu, but only for days that are too close or over.
    const data = weeks(['2026-W52', [1, 2, 3]], ['2027-W01', [1, 2, 3, 4, 5]]);
    const plan = { ...startPlan('2027-W01', 3, [1, 2, 3]), slots: { 1: { dishes: [] }, 2: null } };
    const text = await drawn(data, saved(plan), now);
    expect(text).toContain('2 of 3 days');
    expect(text).toMatch(/Week 1 · Jan 4\s*–\s*10/);
  });

  it('passes over a next week without a menu', async () => {
    const data = weeks(['2026-W52', [1, 2, 3, 4, 5]], ['2027-W02', [1, 2, 3, 4, 5]]);
    expect(await drawn(data, saved(null, { defaultDays: [5] }), now)).toMatch(/Week 2 /);
  });

  it('takes the days of the settings before a plan is started', async () => {
    expect(await drawn(weeks(['2027-W01', [1, 2, 3, 4, 5]]), saved(null, { defaultDays: [1, 5] }), now)).toContain('0 of 2 days');
  });

  it('says when all days are planned, and when there is no menu', async () => {
    expect(await drawn(weeks(['2027-W01', [1]]), saved({ ...startPlan('2027-W01', null, [1]), slots: { 1: null } }), now)).toContain('Planned');
    expect(await drawn(weeks(), saved(null), now)).toContain('No menu yet');
  });
});
