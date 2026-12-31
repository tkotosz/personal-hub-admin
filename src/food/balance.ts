import type { Burned, FoodDay } from './api.ts';
import { kcalText } from './words.ts';

/** What was eaten beside what is burned. Pure, so unit-tested. All of it is an estimate. */

/** The calories to eat on a day: what the owner usually burns, and the goal added to it; null while that is not known. */
export const targetOf = (goal: number, burned: Burned | undefined): number | null => (burned === undefined || burned.usual === null ? null : burned.usual + goal);

/**
 * What is left of the target; below zero, how much is over it. Null when the day does not say: a past day with a meal
 * nobody told of looks like one of eating little.
 */
export function leftOf(day: Pick<FoodDay, 'day' | 'complete' | 'missing' | 'values'>, target: number | null, now: string): number | null {
  const isWhole = day.complete && (day.day === now || day.missing.length === 0);
  return target === null || !isWhole ? null : target - day.values.kcal;
}

/** `850 kcal left`, `120 kcal over` */
export const leftText = (left: number): string => (Math.round(left) < 0 ? `${kcalText(-left)} over` : `${kcalText(Math.max(0, left))} left`);

/** A kilogram of the body is worth about 7,700 kcal. */
const KCAL_PER_KILOGRAM = 7700;

/** `as many as you burn`, `300 fewer than you burn: about 0.3 kg a week less` */
export function goalText(goal: number): string {
  if (goal === 0) return 'as many as you burn: the weight stays';
  const kilograms = ((Math.abs(goal) * 7) / KCAL_PER_KILOGRAM).toFixed(1);
  return `${Math.abs(goal)} ${goal < 0 ? 'fewer' : 'more'} than you burn: about ${kilograms} kg a week ${goal < 0 ? 'less' : 'more'}`;
}
