/** Weights as they are typed and written: pure, so unit-tested. The inventory keeps whole grams. */

/** `SCALE`: weighed at home; `MAKER`: what its maker says. */
export type WeightSource = 'SCALE' | 'MAKER';
export type Weight = { grams: number; from: WeightSource };

export const WEIGHT_FROM: Record<WeightSource, string> = { SCALE: 'weighed', MAKER: 'from the maker' };

const TYPED = /^(\d[\d\s]*(?:[.,]\d+)?)\s*(k?g)?$/i;
const MOST = 1_000_000;

/**
 * `650`, `650 g`, `1 200` or `1,2 kg` in grams; null for anything else, for what the inventory does not take, and for
 * `1.200` without a unit or in grams: it may be meant as 1200.
 */
export function typedGrams(text: string): number | null {
  const [, number, unit] = TYPED.exec(text.trim()) ?? [];
  if (number === undefined) return null;
  const isKilograms = unit?.toLowerCase() === 'kg';
  if (!isKilograms && /[.,]\d{3}$/.test(number)) return null;
  const grams = Math.round(Number(number.replace(/\s/g, '').replace(',', '.')) * (isKilograms ? 1000 : 1));
  return grams >= 1 && grams <= MOST ? grams : null;
}

/** What is wrong with a weight as it is typed, for its input; empty when nothing is, or nothing is typed. */
export const weightProblem = (text: string): string => (text.trim() === '' || typedGrams(text) !== null ? '' : 'From 1 g to 1000 kg, written as 650, 1200 or 1,2 kg');

/** `650 g`, `1.25 kg`, `12.4 kg`. */
export function gramsText(grams: number): string {
  if (grams < 1000) return `${grams} g`;
  return `${(grams / 1000).toFixed(grams < 9995 ? 2 : 1)} kg`;
}

/** `650 g, weighed` */
export const weightText = ({ grams, from }: Weight): string => `${gramsText(grams)}, ${WEIGHT_FROM[from]}`;
