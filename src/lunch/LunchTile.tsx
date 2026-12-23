import type { Ask } from '../home/widget.ts';
import { Tile } from '../ui/parts.tsx';
import { publishedWeeks, type WeeksAnswer } from './api.ts';
import type { WeekKey } from './core/types.ts';
import { addDays, defaultWeek, eligibleDays, mondayOfWeek, publishedDays } from './core/weeks.ts';
import { planKey, readPlan, readPreferences, settingsKey, type Kept } from './store.ts';

export const weeksQuery = 'query LunchWeeks { syncTeletalWeeks { weeks { week days } } }';

/** The week to order for next, how many of its days are planned, and how many can be; null when there is no such week. */
export type LunchAnswer = { next: { week: WeekKey; planned: number; days: number } | null };

/** Counts the days of the week the page opens on. Only the count stays on the device, not the plan. */
export async function countPlanned(data: unknown, ask: Ask, now = new Date()): Promise<LunchAnswer> {
  const weeks = publishedWeeks(data as Pick<WeeksAnswer, 'syncTeletalWeeks'>);
  const week = defaultWeek(weeks, now);
  if (!week) return { next: null };
  const { plan, settings } = (await ask(
    'query LunchPlan($plan: String!, $settings: String!) { plan: preferences(key: $plan) { document } settings: preferences(key: $settings) { document } }',
    { plan: planKey(week), settings: settingsKey },
  )) as { plan: Kept; settings: Kept };
  const saved = readPlan(plan, week);
  const chosen = saved?.selectedDays ?? readPreferences(settings).defaultDays;
  const days = eligibleDays(week, now, publishedDays(weeks.find(({ key }) => key === week))).filter(day => chosen.includes(day));
  return { next: { week, planned: days.filter(day => saved && Object.hasOwn(saved.slots, day)).length, days: days.length } };
}

const dates = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "Week 1 · Jan 4 – 10" */
function weekLabel(week: WeekKey): string {
  const monday = mondayOfWeek(week)!;
  return `Week ${Number(week.slice(-2))} · ${dates.formatRange(monday, addDays(monday, 6))}`;
}

/** The Home widget: how much of the next week is planned. */
export function LunchTile({ next }: LunchAnswer) {
  if (next === null) return <Tile small big="No menu yet" sub="Teletál" />;
  const { week, planned, days } = next;
  if (days > 0 && planned === days) return <Tile small big="Planned" sub={weekLabel(week)} />;
  return <Tile big={`${planned} of ${days} days`} sub={weekLabel(week)} />;
}
