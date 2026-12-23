import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newPreferences, startPlan } from './core/planning.ts';
import type { Dish, Plan } from './core/types.ts';
import { planDocument, planKey, planStore, readPlan, readPreferences, settingsKey, weeksAhead, type Saved, type Start } from './store.ts';

const week = '2027-W01';
const dish: Dish = {
  id: '1:F1', day: 1, code: 'F1', name: 'Made-up stew', price: 2000, category: 'Mains', menuName: 'Mains', course: 'main',
  kcal: 640, components: [{ name: 'Made-up stew', kcal: 640, photo: null }], photo: null,
};
const picked: Plan = {
  ...startPlan(week, 2),
  slots: { 1: { id: '1:F1', kind: 'custom', dishes: [dish], price: 2000, title: 'Stew' }, 3: null },
  custom: { 2: { rows: [{ course: 'main', dish }, { course: 'soup' }], stage: 'overview', overLimit: [] } },
};
const start = (saved: Partial<Saved> = {}): Start => ({
  plans: {}, preferences: newPreferences, weeks: [], source: { enabled: true, status: { lastSuccessAt: null, failingSince: null } }, ...saved,
});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A store whose saves are recorded; `fails` makes them fail. */
function recorded(from: Start) {
  const sent: string[] = [];
  const hub = { fails: false };
  const store = planStore(from, async (key) => {
    if (hub.fails) throw new Error('out of reach');
    sent.push(key);
  });
  return { store, sent, hub };
}

describe('what is saved', () => {
  it('leaves the details out, and is read back the same', () => {
    const document = planDocument(picked);
    expect(JSON.stringify(document)).not.toContain('components');
    expect(planDocument(readPlan({ document: JSON.parse(JSON.stringify(document)) }, week)!)).toEqual(document);
  });

  it('is refused when it is something else', () => {
    expect(readPlan(null, week)).toBeNull();
    expect(() => readPlan({ document: { piles: [] } }, week)).toThrow();
    expect(() => readPlan({ document: planDocument(picked) }, '2027-W02')).toThrow();
    expect(readPreferences(null)).toEqual(newPreferences);
    expect(() => readPreferences({ document: null })).toThrow();
  });

  it('is asked for this week and the next four', () => {
    expect(weeksAhead(new Date('2026-12-23T12:00:00Z'))).toEqual(['2026-W52', '2026-W53', '2027-W01', '2027-W02', '2027-W03']);
  });
});

describe('the store', () => {
  it('saves nothing until something changes, then only that', async () => {
    const { store, sent } = recorded(start());
    store.save(start(), () => {});
    await vi.runAllTimersAsync();
    expect(sent).toEqual([]);
    store.save(start({ plans: { [week]: picked } }), () => {});
    await vi.runAllTimersAsync();
    store.save(start({ plans: { [week]: picked }, preferences: { ...newPreferences, weeklyBudget: 9000 } }), () => {});
    await vi.runAllTimersAsync();
    expect(sent).toEqual([planKey(week), settingsKey]);
  });

  it('saves again what failed, with the next change', async () => {
    const { store, sent, hub } = recorded(start());
    const failed = vi.fn();
    hub.fails = true;
    store.save(start({ plans: { [week]: picked } }), failed);
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledOnce();
    hub.fails = false;
    store.save(start({ plans: { [week]: picked } }), failed);
    await vi.runAllTimersAsync();
    expect(sent).toEqual([planKey(week)]);
  });

  it('takes over what another device saved, whatever the order of its keys', async () => {
    const here = start({ plans: { [week]: picked } });
    const { store } = recorded(here);
    const reordered = Object.fromEntries(Object.entries(picked).reverse()) as unknown as Plan;
    expect((await store.refresh(async () => start({ plans: { [week]: reordered } }), () => here)).plans).toEqual({});

    const there = { ...picked, selectedDays: [1] };
    const fresh = await store.refresh(async () => start({ plans: { [week]: there }, preferences: { ...newPreferences, weeklyBudget: 9000 } }), () => here);
    expect(fresh.plans).toEqual({ [week]: there });
    expect(fresh.preferences?.weeklyBudget).toBe(9000);
  });

  it('keeps a change of its own that is not saved yet, or was saved while reading', async () => {
    const mine = start({ plans: { [week]: picked } });
    const theirs = start({ plans: { [week]: { ...picked, selectedDays: [1] } } });
    const { store } = recorded(start());
    expect((await store.refresh(async () => theirs, () => mine)).plans).toEqual({});

    const saveMeanwhile = async () => {
      store.save(mine, () => {});
      await vi.runAllTimersAsync();
      return theirs;
    };
    expect((await store.refresh(saveMeanwhile, () => mine)).plans).toEqual({});
  });
});
