import { graphql, type UserError } from '../api.ts';
import { saver } from '../ui/saver.ts';
import { publishedWeeks, weeksFields, type MenuSource, type WeeksAnswer } from './api.ts';
import { newPreferences, restorePlan, restorePreferences, type StoredPlan } from './core/planning.ts';
import type { Dish, Plan, Preferences, PublishedWeek, WeekKey } from './core/types.ts';
import { addDays, isoWeek, todayInBudapest } from './core/weeks.ts';

/**
 * The plans and the settings are kept in the hub's preferences, so every device shares them: one document for each week's
 * plan and one for the settings.
 */
export const settingsKey = 'lunch.settings';
export const planKey = (week: WeekKey) => `lunch.plan.${week.toLowerCase()}`;

export type Saved = { plans: Record<WeekKey, Plan>; preferences: Preferences };
/** What the page starts with: what was saved, and the weeks the hub has a menu for. */
export type Start = Saved & { weeks: PublishedWeek[]; source: MenuSource };

export type Kept = { document: unknown } | null;

/** This week and the next four, as far ahead as the hub keeps menus. */
export const weeksAhead = (now: Date): WeekKey[] => [0, 1, 2, 3, 4].map(week => isoWeek(addDays(todayInBudapest(now), week * 7)));

/** A saved plan; null when the week has none. Throws on something else than a plan of the week, so it is never saved over. */
export function readPlan(kept: Kept, week: WeekKey): Plan | null {
  if (kept === null) return null;
  const stored = kept.document as StoredPlan | null;
  if (typeof stored?.id !== 'string' || stored.week !== week) throw new Error(`The saved plan of ${week} cannot be read.`);
  return restorePlan(stored);
}

/** The saved settings; the defaults when there are none. */
export function readPreferences(kept: Kept): Preferences {
  if (kept === null) return newPreferences;
  if (kept.document === null || typeof kept.document !== 'object') throw new Error('The saved settings cannot be read.');
  return restorePreferences(kept.document);
}

export async function loadStart(token: string, now = new Date()): Promise<Start> {
  const weeks = weeksAhead(now);
  const saved = weeks.map((week, index) => `plan${index}: preferences(key: "${planKey(week)}") { document }`);
  const answer = await graphql<WeeksAnswer & { settings: Kept } & Record<string, unknown>>(
    token,
    `query Lunch { ${weeksFields} settings: preferences(key: "${settingsKey}") { document } ${saved.join(' ')} }`,
  );
  const plans = weeks.flatMap((week, index) => readPlan(answer[`plan${index}`] as Kept, week) ?? []);
  return {
    // A week whose plan was not read cannot be planned: that would save over it.
    weeks: publishedWeeks(answer).filter(({ key }) => weeks.includes(key)),
    source: answer.syncTeletalWeeks.source,
    plans: Object.fromEntries(plans.map(plan => [plan.week, plan])),
    preferences: readPreferences(answer.settings),
  };
}

export async function savePreferences(token: string, key: string, document: object): Promise<void> {
  const { savePreferences } = await graphql<{ savePreferences: { userErrors: UserError[] } }>(
    token,
    'mutation SaveLunch($key: String!, $document: JSON!) { savePreferences(key: $key, document: $document) { preferences { updatedAt } userErrors { path code message } } }',
    { key, document },
  );
  if (savePreferences.userErrors.length > 0) throw new Error(savePreferences.userErrors.map(e => e.message).join(' '));
}

/** A planned dish without the details from Teletál's page, which the hub keeps and gives again. */
function withoutDetails({ components, photo, ...dish }: Dish): Dish {
  return { ...dish, kcal: null };
}

/** The plan as it is saved. */
export function planDocument(plan: Plan): Plan {
  const slots = Object.entries(plan.slots).map(([day, option]) => [
    day,
    option && { ...option, dishes: option.dishes.map(withoutDetails) },
  ]);
  const custom = Object.entries(plan.custom).map(([day, draft]) => [
    day,
    { ...draft, rows: draft.rows.map(row => (row.dish ? { ...row, dish: withoutDetails(row.dish) } : row)) },
  ]);
  return { ...plan, slots: Object.fromEntries(slots), custom: Object.fromEntries(custom) };
}

const documents = ({ plans, preferences }: Saved): [string, object][] => [
  [settingsKey, preferences],
  ...Object.values(plans).map((plan): [string, object] => [planKey(plan.week), planDocument(plan)]),
];

/** The value as text that is the same whatever the order of the keys: the hub's database does not keep it. */
const text = (value: object): string =>
  JSON.stringify(value, (_, part: unknown) =>
    part !== null && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  );

const texts = (saved: Saved) => new Map(documents(saved).map(([key, document]) => [key, text(document)]));

/** Saves the documents that changed since they were last read or saved, and takes over what another device saved. */
export function planStore(start: Saved, send: (key: string, document: object) => Promise<void>) {
  /** Each document as the hub has it, as far as this page knows. */
  const kept = texts(start);
  const saving = saver<Saved>(async saved => {
    for (const [key, document] of documents(saved)) {
      const now = text(document);
      if (now === kept.get(key)) continue;
      await send(key, document);
      kept.set(key, now);
    }
  });
  return {
    save: saving.later,
    flush: saving.flush,
    /**
     * What `load` gives, with only the plans and settings that another device changed. Those with a change of this page
     * that is not saved yet, or was saved while loading, stay as they are here.
     */
    async refresh(load: () => Promise<Start>, current: () => Saved) {
      const before = new Map(kept);
      const fresh = await load();
      const here = texts(current());
      const changed = new Set<string>();
      for (const [key, there] of texts(fresh)) {
        if (there === before.get(key) || kept.get(key) !== before.get(key) || here.get(key) !== before.get(key)) continue;
        kept.set(key, there);
        changed.add(key);
      }
      return {
        weeks: fresh.weeks,
        source: fresh.source,
        plans: Object.fromEntries(Object.entries(fresh.plans).filter(([week]) => changed.has(planKey(week)))),
        preferences: changed.has(settingsKey) ? fresh.preferences : null,
      };
    },
  };
}
