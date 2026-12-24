import type { FoodUnit, MealKind } from './api.ts';

/** How food is written. Pure, so unit-tested. */
export const MEALS: MealKind[] = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'];
export const MEAL_NAMES: Record<MealKind, string> = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner', SNACK: 'Snacks' };

export const kcalText = (kcal: number): string => `${Math.round(kcal).toLocaleString('en-US')} kcal`;

/** `12,450 Ft` */
export const forintsText = (forints: number): string => `${Math.round(forints).toLocaleString('en-US')} Ft`;

/** At most one decimal, none when it is whole. */
export const plain = (value: number): string => String(Math.round(value * 10) / 10);

/** `150 g`, `2 pieces`, `half a portion`. */
export function amountText(amount: number, unit: FoodUnit): string {
  if (unit === 'GRAM') return `${plain(amount)} g`;
  const word = unit === 'PIECE' ? 'piece' : 'portion';
  if (amount === 0.5) return `half a ${word}`;
  return amount === 1 ? `1 ${word}` : `${String(Math.round(amount * 100) / 100)} ${word}s`;
}

/** `2 × Coffee`; one of it is only its name. */
export const timesText = (amount: number | null, name: string): string => (amount === null || amount === 1 ? name : `${String(Math.round(amount * 100) / 100)} × ${name}`);

/** What a food's values are for. */
export const PER: Record<FoodUnit, string> = { GRAM: '100 g', PIECE: 'a piece', PORTION: 'a portion' };

/** `Breakfast and dinner not entered yet`; null when nothing is missing. */
export function missingText(missing: MealKind[]): string | null {
  if (missing.length === 0) return null;
  const names = missing.map((kind) => MEAL_NAMES[kind].toLowerCase());
  const all = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${all[0].toUpperCase()}${all.slice(1)} not entered yet`;
}

/** A number as it is typed: `1,5` is 1.5; null for what is none, or not above zero. */
export function typedNumber(text: string, orZero = false): number | null {
  const written = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(written)) return null;
  const value = Number(written);
  return value > 0 || orZero ? value : null;
}
